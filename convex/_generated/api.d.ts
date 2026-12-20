/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agentMcp from "../agentMcp.js";
import type * as calls from "../calls.js";
import type * as chat from "../chat.js";
import type * as crons from "../crons.js";
import type * as extensions from "../extensions.js";
import type * as guest from "../guest.js";
import type * as http from "../http.js";
import type * as memory from "../memory.js";
import type * as memoryHttp from "../memoryHttp.js";
import type * as roomHttp from "../roomHttp.js";
import type * as rooms from "../rooms.js";
import type * as search from "../search.js";
import type * as semantic from "../semantic.js";
import type * as tts from "../tts.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agentMcp: typeof agentMcp;
  calls: typeof calls;
  chat: typeof chat;
  crons: typeof crons;
  extensions: typeof extensions;
  guest: typeof guest;
  http: typeof http;
  memory: typeof memory;
  memoryHttp: typeof memoryHttp;
  roomHttp: typeof roomHttp;
  rooms: typeof rooms;
  search: typeof search;
  semantic: typeof semantic;
  tts: typeof tts;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
  mcp: import("@convex-dev/mcp/_generated/component.js").ComponentApi<"mcp">;
  supermemory: import("@waynesutton/convex-supermemory/_generated/component.js").ComponentApi<"supermemory">;
};
