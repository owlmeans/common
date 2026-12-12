/** The HTTP status a provider (or a proxy in front of one) answers when it is out of capacity for now. */
export const RATE_LIMIT_STATUS = 429

/** The shortest wait before a rate-limited call is asked again. */
export const RATE_LIMIT_DELAY_MIN_MS = 2_000

/** The longest wait before a rate-limited call is asked again. */
export const RATE_LIMIT_DELAY_MAX_MS = 10_000

/**
 * How long one retry loop may wait on rate limits WITHOUT counting them as attempts. Past it a 429 is an
 * ordinary failed attempt again, so a provider that stays at capacity ends the call instead of hanging it.
 */
export const RATE_LIMIT_WAIT_BUDGET_MS = 10 * 60_000

/** How deep a carrier's `cause` / `realError` chain is read for the status. */
export const RATE_LIMIT_CAUSE_DEPTH = 5

/** LangChain's code for a provider's rate limit (`lc_error_code`). */
export const RATE_LIMIT_LC_CODE = 'MODEL_RATE_LIMIT'

/** A 429 that no wait clears — the account's quota or billing is spent. */
export const QUOTA_EXHAUSTED = /insufficient_quota|exceeded your current quota|billing/i

/**
 * A message that leads with the status, the way the OpenAI SDK and proxies phrase it: `429 Codex model temporarily
 * at capacity`, or bracketed as an OmniRoute stream error does: `[429]: Codex is at capacity, please try again later`.
 */
export const RATE_LIMIT_MESSAGE = /^\s*\[?429\b/

/** The provider error `type` of a rate limit — OpenAI's and Anthropic's, and a proxy's that copies them. */
export const RATE_LIMIT_TYPES: ReadonlySet<string> = new Set(['rate_limit_error'])

/**
 * The provider error `code`s of a rate limit: OpenAI's `rate_limit_exceeded`, and OmniRoute's `model_cooldown`
 * (`All credentials for model … are cooling down`) — a stream error that carries no HTTP status at all.
 */
export const RATE_LIMIT_CODES: ReadonlySet<string> = new Set(['rate_limit_exceeded', 'model_cooldown'])
