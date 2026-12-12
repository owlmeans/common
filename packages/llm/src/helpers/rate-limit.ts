import {
  QUOTA_EXHAUSTED, RATE_LIMIT_CAUSE_DEPTH, RATE_LIMIT_CODES, RATE_LIMIT_DELAY_MAX_MS, RATE_LIMIT_DELAY_MIN_MS,
  RATE_LIMIT_LC_CODE, RATE_LIMIT_MESSAGE, RATE_LIMIT_STATUS, RATE_LIMIT_TYPES,
} from './rate-limit/consts.js'
import type { RateLimitHelper } from './rate-limit/types.js'

/**
 * A provider out of capacity for now (`429`). Asked again at once, every caller retries in step with the
 * provider's own cooldown and meets the same refusal on each attempt until the attempts run out — so
 * `withRetry` waits a RANDOM delay first, which spreads concurrent callers apart, and does not count the
 * failure: a busy provider is not a bad answer.
 *
 * `random` is injectable for tests; it answers in `[0, 1)` like `Math.random`.
 */
export const createRateLimitHelper = (random: () => number = Math.random): RateLimitHelper => {
  const statusOf = (value: Record<string, unknown>): unknown =>
    value.status ?? value.statusCode ?? (value.response as Record<string, unknown> | undefined)?.status

  const textOf = (value: Record<string, unknown>): string => [
    typeof value.message === 'string' ? value.message : '',
    typeof value.code === 'string' ? value.code : '',
    typeof (value.error as Record<string, unknown> | undefined)?.code === 'string' ? (value.error as Record<string, unknown>).code as string : '',
    typeof (value.error as Record<string, unknown> | undefined)?.type === 'string' ? (value.error as Record<string, unknown>).type as string : '',
  ].join(' ')

  const isRateLimited: RateLimitHelper['isRateLimited'] = e => {
    let current: unknown = e
    let limited = false
    for (let depth = 0; depth <= RATE_LIMIT_CAUSE_DEPTH && current != null && typeof current === 'object'; depth++) {
      const value = current as Record<string, unknown>
      // A spent quota anywhere in the chain is never a wait's to clear.
      if (QUOTA_EXHAUSTED.test(textOf(value))) return false
      const body = value.error as Record<string, unknown> | undefined
      if (Number(statusOf(value)) === RATE_LIMIT_STATUS || value.lc_error_code === RATE_LIMIT_LC_CODE
        || (typeof value.message === 'string' && RATE_LIMIT_MESSAGE.test(value.message))
        || [value.type, body?.type].some(type => typeof type === 'string' && RATE_LIMIT_TYPES.has(type))
        || [value.code, body?.code].some(code => typeof code === 'string' && RATE_LIMIT_CODES.has(code))) limited = true
      current = value.cause ?? value.realError
    }

    return limited
  }

  const delayMs: RateLimitHelper['delayMs'] = () =>
    RATE_LIMIT_DELAY_MIN_MS + Math.floor(random() * (RATE_LIMIT_DELAY_MAX_MS - RATE_LIMIT_DELAY_MIN_MS + 1))

  return { isRateLimited, delayMs }
}

export const rateLimitHelper = createRateLimitHelper()
