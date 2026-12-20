import { defineApp } from "convex/server";
import { v } from "convex/values";
import staticHosting from "@convex-dev/static-hosting/convex.config";

// The static site owns "/". App HTTP routes (convex/http.ts) are served under /api.
const app = defineApp({
  httpPrefix: "/api",
  env: {
    ALLOWED_ORIGINS: v.optional(v.string()),
    WEB_SEARCH_DAILY_CENTS: v.optional(v.string()),
    TURN_KEY_ID: v.optional(v.string()),
    TURN_API_TOKEN: v.optional(v.string()),
  },
});
app.use(staticHosting, { httpPrefix: "/" });

export default app;
