import type { RateLimitHelper } from '@owlmeans/llm'

export interface BusyWaitDeps {
  /** What the wait is told under in the log. */
  action: string
  rateLimit?: RateLimitHelper
  sleep?: (ms: number) => Promise<void>
}

/** The patience of ONE round with a provider that is out of capacity for now, or did not finish its answer. */
export interface BusyWait {
  /**
   * Waits a random while when `e` is a rate limit and says that the same round may be asked again — `false` for any
   * other error, and once the round has waited its budget (`RATE_LIMIT_WAIT_BUDGET_MS`).
   */
  over: (e: unknown) => Promise<boolean>
  /**
   * Whether `e` is an answer that was thrown away (`AgentCallDiscardedError`) and the same model may be asked the same
   * round again at once — nothing says it could not answer. `false` once that happened `AGENT_DISCARDED_RETRIES` times.
   */
  again: (e: unknown) => boolean
}
