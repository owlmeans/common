import type { AbstractRequest } from '@owlmeans/entrypoint'
import type { BasicContext } from '@owlmeans/context'

/**
 * How the HTTP client repeats a request whose CONNECTION failed: truncated exponential backoff with
 * jitter. Nothing an answer says is ever retried — a 5xx, a 429 or a 408 came from a server.
 */
export interface RetryPolicy {
  /** Retries after the first attempt. */
  retries: number
  /** The first retry's delay, in milliseconds. */
  minDelay: number
  /** The ceiling no computed delay passes, in milliseconds. */
  maxDelay: number
  /** Geometric growth of the delay per retry. */
  factor: number
  /** ± share of randomization on each computed delay (`0.2` = ±20 %). */
  jitter: number
  /**
   * Only a request that provably never left is retried — a refused connection, a failed DNS lookup —
   * whatever the method. Never a dropped connection, a timeout or an answer.
   */
  unsentOnly?: boolean
}

/** The api client's slice of `cfg.http`. */
export interface HttpClientSettings {
  /**
   * The retry policy of every call this context makes; `false` turns retries off. Unset, nothing
   * retries — `appendApiRetry(ctx, policy)` installs a default only here.
   */
  retry?: RetryPolicy | false
}

/** The connectivity-class failures a network status hears about: a connection that failed. */
export type NetworkFailureReason = 'network'

/** One failed attempt, as a network status hears it — never a body, a header or a query. */
export interface NetworkFailure {
  /** The entrypoint alias of the call. */
  alias: string
  reason: NetworkFailureReason
  /** The transport code of a request that got no answer (`ERR_NETWORK`, `ECONNREFUSED`…). */
  code?: string
}

/**
 * What the api client tells a network status (`API_NETWORK_STATUS`) about its calls. Only a failed
 * connection is reported; any answer — a 5xx, a 429, a refusal — means the connection works, and a
 * timeout or a caller's abort is reported as nothing.
 */
export interface NetworkStatusReporter {
  /** A failed connection is being retried. */
  reportRetry: (failure: NetworkFailure) => void
  /** A failed connection the rules do not retry (a POST that may have been applied, a signed call). */
  reportFailure: (failure: NetworkFailure) => void
  /** Retries were allowed and every one of them failed. */
  reportExhausted: (failure: NetworkFailure) => void
  /** One tick of a poll (`request.poll`) lost its connection and was skipped. */
  reportPollFailure: (failure: NetworkFailure) => void
  /** The application answered — any status, refusals included. */
  reportAnswer: (alias: string) => void
}

/** Why an attempt ended the way it did. */
export type RetryReason = NetworkFailureReason | 'timeout' | 'canceled' | 'answer' | 'unknown'

/** What one attempt's outcome says about repeating it. */
export interface RetryClassification {
  /** The connection failed: repeating the request may succeed (an answer is never transient). */
  transient: boolean
  /** The request provably never left, so repeating it is safe for any method. */
  unsent: boolean
  /** A failed connection a network status shows. */
  reportable: boolean
  reason: RetryReason
  code?: string
  status?: number
}

/** How one request may be repeated — the installed policy shaped by the request. */
export interface RetryPlan {
  /** The installed policy, or `null` when none is installed or the caller passed `retry: false`. */
  policy: RetryPolicy | null
  /** Retries allowed after the first attempt: 0 for a poll, a binary body or no policy. */
  retries: number
  /** The method is safe (GET, HEAD, OPTIONS), or the caller vouched for it (`retry: true`, `{ idempotent }`). */
  safe: boolean
  /** Only provably unsent failures may be retried — the policy's rule, or a signed request. */
  unsentOnly: boolean
  /** One tick of a poll. */
  poll: boolean
  /** `retry: false`: one attempt and nothing reported. */
  silent: boolean
}

/** The retry engine of the api client: which requests repeat, when, and after how long. */
export interface ApiRetryHelper {
  /**
   * The plan of one request: the request's override first (`retry: false` → none), then
   * `cfg.http.retry`, else none. A poll, a binary or streamed body, or no policy allow no retry;
   * a request signed under `BED255_AUTH_SCHEME` repeats only when it was provably unsent.
   */
  policyOf: (ctx: Pick<BasicContext<any>, 'cfg'>, request: Pick<AbstractRequest, 'retry' | 'poll' | 'headers'>, method?: string, body?: unknown) => RetryPlan
  /** Classify a thrown transport error or an axios response. */
  classify: (outcome: unknown) => RetryClassification
  /** Whether the attempt numbered `attempt` (0-based retries already made) may be repeated. */
  shouldRetry: (plan: RetryPlan, verdict: RetryClassification, attempt: number) => boolean
  /** The pause before retry `attempt` (0-based): the jittered, truncated exponential backoff. */
  delayOf: (policy: RetryPolicy, attempt: number) => number
  /** Wait `ms`; an abort of `signal` cuts it short with axios's `CanceledError` (`ERR_CANCELED`). */
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>
  /** The report a network status gets for a failed connection. */
  failureOf: (alias: string, verdict: RetryClassification) => NetworkFailure
}
