import type { ActionCtx, MutationCtx } from "./_generated/server";
import type { Fact } from "../shared/memory";
import type { HttpRouter } from "convex/server";

// Keep public-stage grants independent of private memory.
export interface Extensions {
  memory: {
    configured: () => boolean;
    sync(ctx: MutationCtx, space: string, before: Fact[], after: Fact[] | null): Promise<void>;
    rank(ctx: ActionCtx, space: string, question: string, facts: Fact[]): Promise<string[]>;
  };
  mcp: {
    routes(http: HttpRouter): void;
    approve(ctx: MutationCtx, request: string, code: string, seat: string): Promise<boolean>;
  };
}
