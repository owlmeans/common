import { RATE_LIMIT_WAIT_BUDGET_MS, rateLimitHelper } from '@owlmeans/llm'
import { logger } from '@owlmeans/log'
import { AGENT_DISCARDED_RETRIES } from '../consts.js'
import { AgentCallDiscardedError } from '../errors.js'
import type { BusyWait, BusyWaitDeps } from './busy/types.js'

const log = logger('agent')

const pause = async (ms: number): Promise<void> => await new Promise(resolve => setTimeout(resolve, ms))

/**
 * A busy provider is not a bad answer: a run that did an hour of work is not lost to a limit that clears in a minute.
 * The same patience every single call of `@owlmeans/llm` has (`retryHelper.withRetry`), for a round of the loop.
 */
export const makeBusyWait = ({ action, rateLimit = rateLimitHelper, sleep = pause }: BusyWaitDeps): BusyWait => {
  let waited = 0
  let discarded = 0

  return {
    over: async e => {
      if (!rateLimit.isRateLimited(e) || waited >= RATE_LIMIT_WAIT_BUDGET_MS) return false
      const delayMs = rateLimit.delayMs()
      waited += delayMs
      log.debug('Agent model is at capacity, the same round is asked again after a wait', { action, delayMs, waitedMs: waited })
      await sleep(delayMs)

      return true
    },
    again: e => {
      if (!(e instanceof AgentCallDiscardedError) || discarded >= AGENT_DISCARDED_RETRIES) return false
      discarded += 1

      return true
    },
  }
}
