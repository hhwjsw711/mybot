import { env, type QueryCtx } from "./_generated/server";
import { defaults, type Limits } from "../shared/limits";
import { dailyBudget } from "./search";

export const settingsRow = (ctx: Pick<QueryCtx, "db">) => ctx.db.query("adminSettings").unique();
export async function limitsFor(ctx: Pick<QueryCtx, "db">): Promise<Limits> {
  const settings = await settingsRow(ctx);
  return settings ? { ...defaults, ...settings.limits } : { ...defaults, searchCents: dailyBudget(env.WEB_SEARCH_DAILY_CENTS) / 10 };
}
