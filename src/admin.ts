import { AuthClient } from "@convex-dev/auth/browser";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { dashboard, element, focusStyles } from "./adminView";

const login = element<HTMLFormElement>("login");
const status = element("authStatus");
const primary = login.querySelector<HTMLButtonElement>(".primary")!;
const toggle = element<HTMLButtonElement>("switch");
const logout = element<HTMLButtonElement>("logout");
const password = login.querySelector<HTMLInputElement>('[name="password"]')!;
const code = login.querySelector<HTMLInputElement>('[name="code"]')!;
let creating = false;
focusStyles();
login.onsubmit = e => e.preventDefault();

async function start() {
  const url = (import.meta as ImportMeta & { env: { VITE_CONVEX_URL: string } }).env.VITE_CONVEX_URL;
  const client = new ConvexHttpClient(url);
  const session = new AuthClient({
    mode: "spa", storage: sessionStorage, storageNamespace: "avatar-admin-" + url,
    authApi: {
      refreshSession: refreshToken => client.mutation(api.auth.refreshSession, { refreshToken }),
      signOut: async refreshToken => { await client.mutation(api.auth.signOut, { refreshToken }); },
    },
  });
  const access = element("access");
  const workspace = element("workspace");
  // HttpClient has no token refresh loop. Only retry a request rejected before execution.
  class ExpiredSession extends Error {}
  async function authorized<T>(run: (client: ConvexHttpClient) => Promise<T>, refresh = false): Promise<T> {
    const token = await session.fetchAccessToken({ forceRefreshToken: refresh });
    if (!token) throw new Error("Sign in again.");
    const authenticated = new ConvexHttpClient(url, {
      auth: token,
      fetch: async (input, init) => {
        const response = await fetch(input, init);
        if (response.status === 401) throw new ExpiredSession();
        return response;
      },
    });
    try { return await run(authenticated); }
    catch (error) {
      if (!refresh && error instanceof ExpiredSession) return authorized(run, true);
      throw error;
    }
  }
  const load = () => authorized(c => c.query(api.admin.overview, {}));
  const view = dashboard(load, async (limits, revision, messages) => {
    await authorized(c => c.mutation(api.admin.save, { limits, revision, messages }));
  }, () => authorized(c => c.action(api.admin.balances, {})));
  function close() {
    workspace.hidden = logout.hidden = true;
    access.hidden = false;
    view.clear();
    login.reset();
    if (creating) setMode(false);
    status.textContent = "Signed out.";
  }
  async function open() {
    const data = await load();
    if (!session.getSnapshot().isAuthenticated) return;
    view.fill(data);
    login.reset();
    access.hidden = true;
    workspace.hidden = logout.hidden = false;
    status.textContent = "";
  }
  logout.onclick = async () => {
    if (view.dirty()) {
      if (!element("analytics").hidden) location.hash = "settings";
      element("notice").textContent = "Save or discard your changes before signing out.";
      requestAnimationFrame(() => element("notice").scrollIntoView({block:"center"}));
      return;
    }
    close();
    try { await session.signOut(); }
    catch { status.textContent = "Could not confirm sign-out. Close this tab."; }
  };
  toggle.onclick = () => setMode(!creating);
  function setMode(create: boolean) {
    creating = create;
    element("invite").hidden = !creating;
    code.required = creating;
    code.value = password.value = "";
    password.autocomplete = creating ? "new-password" : "current-password";
    password.minLength = creating ? 12 : 1;
    element("intro").textContent = creating ? "Use your invited email, a password of at least 12 characters and your 15-minute setup code." : "Manage voice, chat and search limits.";
    element("access").querySelector("h1")!.textContent = creating ? "Create admin account" : "Sign in to Avatar";
    primary.textContent = creating ? "Create account" : "Sign in";
    toggle.textContent = creating ? "Back to sign in" : "Create an admin account";
    status.textContent = "";
  }
  login.onsubmit = async e => {
    e.preventDefault();
    if (primary.disabled) return;
    primary.disabled = toggle.disabled = true;
    status.textContent = creating ? "Creating account…" : "Signing in…";
    const username = String(new FormData(login).get("username")).trim().toLowerCase();
    const credentials = { username, password: password.value };
    try {
      const result = creating ? await client.mutation(api.users.register, { ...credentials, code: code.value.trim() })
        : await client.mutation(api.auth.signInWithUsernamePassword, credentials);
      if (result.status !== "complete") throw new Error("Access denied.");
      await session.setSession(result.tokens);
      await open();
    } catch {
      status.textContent = creating ? "Check your invitation, username and password. Setup codes expire after 15 minutes." : "Could not sign in. Check your connection and credentials.";
    } finally { primary.disabled = toggle.disabled = false; }
  };
  await session.init();
  session.subscribe(() => { if (!session.getSnapshot().isAuthenticated && !workspace.hidden) close(); });
  primary.disabled = false;
  status.textContent = "";
  if (session.getSnapshot().isAuthenticated) await open();
}
start().catch(() => { status.textContent = "Cannot connect to admin. Check the deployment and refresh."; });
