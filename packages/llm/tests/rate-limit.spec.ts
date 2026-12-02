import { describe, expect, test } from 'bun:test'
import {
  createRateLimitHelper, createRetryHelper, LlmRetryExceededError, RATE_LIMIT_DELAY_MAX_MS, RATE_LIMIT_DELAY_MIN_MS,
  RATE_LIMIT_WAIT_BUDGET_MS,
} from '../src/index.js'

/** What the OpenAI SDK throws through a proxy out of capacity, wrapped once like a plugin carrier does. */
const capacity = (): Error => {
  const sdk = Object.assign(new Error('429 Codex model temporarily at capacity'), { status: 429 })

  return Object.assign(new Error('model call failed'), { cause: sdk })
}

describe('helpers/rate-limit — a 429 a wait clears', () => {
  const { isRateLimited } = createRateLimitHelper()

  test('reads the status, LangChain\'s code or a leading 429 — through a carrier', () => {
    expect(isRateLimited(capacity())).toBe(true)
    expect(isRateLimited({ statusCode: 429 })).toBe(true)
    expect(isRateLimited({ response: { status: 429 } })).toBe(true)
    expect(isRateLimited({ lc_error_code: 'MODEL_RATE_LIMIT' })).toBe(true)
    expect(isRateLimited(Object.assign(new Error('carrier'), { realError: new Error('429 Too Many Requests') }))).toBe(true)
  })

  test('reads the two shapes OmniRoute streams with no HTTP status (SPEC-3YJRH, live)', () => {
    expect(isRateLimited(new Error('[429]: Codex is at capacity, please try again later'))).toBe(true)
    const cooldown = Object.assign(new Error('All credentials for model gpt-6.2-sol are cooling down'), { code: 'model_cooldown', type: 'rate_limit_error' })
    expect(isRateLimited(Object.assign(new Error('model call failed'), { cause: cooldown }))).toBe(true)
    expect(isRateLimited({ error: { type: 'rate_limit_error', message: 'slow down' } })).toBe(true)
    expect(isRateLimited({ code: 'rate_limit_exceeded' })).toBe(true)
  })

  test('is never a spent quota, another status or a stray 429 in the text', () => {
    expect(isRateLimited(Object.assign(new Error('429 You exceeded your current quota'), { status: 429, code: 'insufficient_quota' }))).toBe(false)
    expect(isRateLimited({ status: 429, error: { code: 'insufficient_quota' } })).toBe(false)
    expect(isRateLimited({ status: 500 })).toBe(false)
    expect(isRateLimited(new Error('the answer listed 429 items'))).toBe(false)
    expect(isRateLimited(null)).toBe(false)
  })

  test('waits uniformly between 2 and 10 seconds', () => {
    expect(createRateLimitHelper(() => 0).delayMs()).toBe(RATE_LIMIT_DELAY_MIN_MS)
    expect(createRateLimitHelper(() => 0.999999).delayMs()).toBe(RATE_LIMIT_DELAY_MAX_MS)
    const { delayMs } = createRateLimitHelper()
    for (let i = 0; i < 200; i++) {
      const ms = delayMs()
      expect(ms >= 2_000 && ms <= 10_000).toBe(true)
    }
  })
})

describe('helpers/retry — a 429 waits and spends no attempt', () => {
  const recorded = () => {
    const sleeps: number[] = []

    return { sleeps, sleep: async (ms: number) => { sleeps.push(ms) } }
  }

  test('asks the same attempt again after a random wait, and climbs nothing', async () => {
    const { sleeps, sleep } = recorded()
    const retry = createRetryHelper({ sleep, rateLimit: createRateLimitHelper(() => 0.5) })
    const attempts: number[] = []
    const result = await retry.withRetry({ retries: 2 }, async attempt => {
      attempts.push(attempt)
      if (attempts.length <= 5) throw capacity()
      return 'answered'
    })

    expect(result).toBe('answered')
    // Five rate limits on a two-attempt budget: every one asked attempt 0 again.
    expect(attempts).toEqual([0, 0, 0, 0, 0, 0])
    expect(sleeps).toEqual([6_000, 6_000, 6_000, 6_000, 6_000])
  })

  test('counts every other failure, and does not wait for it', async () => {
    const { sleeps, sleep } = recorded()
    const retry = createRetryHelper({ sleep })
    const attempts: number[] = []
    await expect(retry.withRetry({ retries: 3 }, async attempt => {
      attempts.push(attempt)
      throw Object.assign(new Error('500 upstream'), { status: 500 })
    })).rejects.toBeInstanceOf(LlmRetryExceededError)

    expect(attempts).toEqual([0, 1, 2])
    expect(sleeps).toEqual([])
  })

  test('counts a spent quota like any failure', async () => {
    const { sleeps, sleep } = recorded()
    const retry = createRetryHelper({ sleep })
    let calls = 0
    await expect(retry.withRetry({ retries: 2 }, async () => {
      calls += 1
      throw Object.assign(new Error('429 You exceeded your current quota'), { status: 429, code: 'insufficient_quota' })
    })).rejects.toBeInstanceOf(LlmRetryExceededError)

    expect(calls).toBe(2)
    expect(sleeps).toEqual([])
  })

  test('counts a 429 again once the wait budget is spent, so a provider that stays at capacity ends the call', async () => {
    const { sleeps, sleep } = recorded()
    const retry = createRetryHelper({ sleep, rateLimit: createRateLimitHelper(() => 0.999999) })
    let calls = 0
    const failure = await retry.withRetry({ retries: 2 }, async () => {
      calls += 1
      throw capacity()
    }).catch((e: unknown) => e)

    expect(failure).toBeInstanceOf(LlmRetryExceededError)
    // 10 s waits until the budget is reached, then the two counted attempts.
    expect(sleeps.length).toBe(RATE_LIMIT_WAIT_BUDGET_MS / RATE_LIMIT_DELAY_MAX_MS)
    expect(sleeps.every(ms => ms === RATE_LIMIT_DELAY_MAX_MS)).toBe(true)
    expect(calls).toBe(sleeps.length + 2)
    expect(((failure as LlmRetryExceededError).cause as Error).message).toBe('model call failed')
  })

  test('still aborts at once on a fatal error', async () => {
    const { sleeps, sleep } = recorded()
    const retry = createRetryHelper({ sleep })
    const boom = Object.assign(new Error('unrecoverable'), { status: 429 })
    await expect(retry.withRetry({ retries: 5, fatal: e => e === boom ? boom : null }, async () => { throw boom })).rejects.toThrow('unrecoverable')
    expect(sleeps).toEqual([])
  })
})
