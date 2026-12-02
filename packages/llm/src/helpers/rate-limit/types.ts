/**
 * The one answer to "is this a rate limit a wait clears?" and how long to wait — read by `withRetry`, which
 * waits a random delay before asking again and never counts such a failure as an attempt.
 */
export interface RateLimitHelper {
  /**
   * Whether `e` (or a carrier's `cause` / `realError`, a few levels down) is a rate limit a wait clears:
   * a `status` / `statusCode` / `response.status` of 429, LangChain's `MODEL_RATE_LIMIT`, a message that leads
   * with `429` or `[429]`, an error `type` `rate_limit_error`, or a `code` `rate_limit_exceeded` / `model_cooldown`
   * (a proxy's stream error carries no status). A spent quota (`insufficient_quota`) is not — no wait clears it.
   */
  isRateLimited: (e: unknown) => boolean
  /** A random wait in milliseconds, uniformly between the minimum and the maximum (2–10 s). */
  delayMs: () => number
}
