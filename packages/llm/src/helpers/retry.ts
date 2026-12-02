import { logger } from '@owlmeans/log'
import { LlmMediaError, LlmMissconfiguredError, LlmRetryExceededError } from '../errors.js'
import { llmPluginRegistry } from '../plugins/registry.js'
import { rateLimitHelper } from './rate-limit.js'
import { RATE_LIMIT_WAIT_BUDGET_MS } from './rate-limit/consts.js'
import type { FatalErrorResolver, RetryHelper, RetryHelperDeps, RetryOptions } from './retry/types.js'

const log = logger('llm')

/**
 * A misconfiguration — or a media part no rung may receive — is the same on every attempt: no
 * retry, rung or climb can change it.
 *
 * Module-level on purpose: the registry is process-wide — a rule registered through any
 * instance must stop every retry loop of the process.
 */
const resolvers: FatalErrorResolver[] = [
  e => e instanceof LlmMissconfiguredError ? e : null,
  e => e instanceof LlmMediaError ? e : null,
]

/** The first line of what an error says — the log formatter drops the error object itself. */
const reasonOf = (e: unknown): string => ((e instanceof Error ? e.message : String(e)).split('\n')[0] ?? '').slice(0, 300)

const pause = async (ms: number): Promise<void> => await new Promise(resolve => setTimeout(resolve, ms))

export const createRetryHelper = (deps: RetryHelperDeps = {}): RetryHelper => {
  const sleep = deps.sleep ?? pause
  const rateLimit = deps.rateLimit ?? rateLimitHelper

  const registerFatalError = (resolver: FatalErrorResolver): void => {
    resolvers.push(resolver)
  }

  const resolveFatal = (e: unknown, fatal?: FatalErrorResolver): Error | null => {
    const own = fatal?.(e)
    if (own != null) return own
    for (const resolver of resolvers) {
      const found = resolver(e)
      if (found != null) return found
    }
    for (const plugin of Object.values(llmPluginRegistry.plugins)) {
      const found = plugin.isFatal?.(e)
      if (found != null) return found
    }
    return null
  }

  const isFatalError = (e: unknown, fatal?: FatalErrorResolver): Error | null =>
    resolveFatal(e, fatal)

  const withRetry = async <T>(
    { retries, outputErrors = false, fatal, next }: RetryOptions,
    fn: (attempt: number) => Promise<T>
  ): Promise<T> => {
    const exceeded = new LlmRetryExceededError('max-retries')
    let i = 0
    // What this loop has waited on rate limits so far — past the budget a 429 counts as an attempt again.
    let waited = 0
    while (i < retries) {
      try {
        return await fn(i)
      } catch (e) {
        const abort = resolveFatal(e, fatal)
        if (abort != null) throw abort
        exceeded.cause = e
        exceeded.attempt = i
        if (rateLimit.isRateLimited(e) && waited < RATE_LIMIT_WAIT_BUDGET_MS) {
          // A busy provider is not a bad answer: wait a random 2–10 s, so callers refused together do not
          // come back together, and ask the SAME attempt again — no attempt spent, no rung climbed.
          const delayMs = rateLimit.delayMs()
          waited += delayMs
          const fields = { attempt: i, delayMs, waitedMs: waited, reason: reasonOf(e) }
          if (outputErrors) log.warn('Rate limited, the same attempt is asked again after a wait', fields)
          else log.debug('Rate limited, the same attempt is asked again after a wait', fields)
          await sleep(delayMs)
          continue
        }
        if (outputErrors) {
          log.warn('Retry error on attempt', { attempt: i, error: e, reason: reasonOf(e) })
        }
        // Never backwards: a callee may skip attempts, never repeat one.
        i = Math.max(i + 1, next?.(i, e) ?? i + 1)
      }
    }
    throw exceeded
  }

  return { registerFatalError, isFatalError, withRetry }
}

export const retryHelper = createRetryHelper()

/** @deprecated compat:factory-refactor — use `retryHelper.registerFatalError(…)` */
export const registerFatalError = (resolver: FatalErrorResolver): void => retryHelper.registerFatalError(resolver)

/** @deprecated compat:factory-refactor — use `retryHelper.isFatalError(…)` */
export const isFatalError = (e: unknown, fatal?: FatalErrorResolver): Error | null => retryHelper.isFatalError(e, fatal)

/** @deprecated compat:factory-refactor — use `retryHelper.withRetry(…)` */
export const withRetry = <T>(options: RetryOptions, fn: (attempt: number) => Promise<T>): Promise<T> =>
  retryHelper.withRetry(options, fn)
