import { messageLength } from "../shared/limits";

export async function serviceError(res: Response) {
  const data: { error?: unknown; message?: unknown; retryAfter?: unknown } | null = await res.json().catch(() => null);
  return {
    error: typeof data?.error === "string" ? data.error : "",
    message: typeof data?.message === "string" ? data.message.slice(0, messageLength) : "",
    retry: typeof data?.retryAfter === "number" ? data.retryAfter : 0,
  };
}
