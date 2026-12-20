import mcp from "@convex-dev/mcp/convex.config.js";
import supermemory from "@waynesutton/convex-supermemory/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";
import staticHosting from "@convex-dev/static-hosting/convex.config";

// Keep discovery routes at the origin root and serve the app as the fallback.
const app = defineApp({
  env: {
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    AVATAR_ORIGIN: v.optional(v.string()),
    ALLOWED_ORIGINS: v.optional(v.string()),
    WEB_SEARCH_DAILY_CENTS: v.optional(v.string()),
    TURN_KEY_ID: v.optional(v.string()),
    TURN_API_TOKEN: v.optional(v.string()),
  },
});
app.use(staticHosting);
app.use(mcp);
app.use(supermemory, { env: { SUPERMEMORY_API_KEY: app.env.SUPERMEMORY_API_KEY } });

export default app;
