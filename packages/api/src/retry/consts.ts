import type { RetryPolicy } from './types.js'

/** The alias a network status (`NetworkStatusReporter`) is registered under; absent → nothing is reported. */
export const API_NETWORK_STATUS = 'api:network-status'

/**
 * A browser's calls (`@owlmeans/web-client`): 3 retries, 1 s → 2 s → 4 s (cap 8 s, ±20 %) — of a
 * connection-level failure only (`apiRetryHelper.shouldRetry`).
 */
export const BROWSER_RETRY_POLICY: RetryPolicy = Object.freeze({
  retries: 3,
  minDelay: 1_000,
  maxDelay: 8_000,
  factor: 2,
  jitter: 0.2,
})

/**
 * A server's calls (`@owlmeans/server-app`): 2 retries, 200 ms → 400 ms (cap 1 s), of a request that
 * provably never left — never a dropped connection, a timeout or any answer.
 */
export const SERVER_RETRY_POLICY: RetryPolicy = Object.freeze({
  retries: 2,
  minDelay: 200,
  maxDelay: 1_000,
  factor: 2,
  jitter: 0.2,
  unsentOnly: true,
})

/** Methods without side effects (RFC 9110 §9.2.1): a repeat of one can never do anything twice. */
export const SAFE_METHODS: readonly string[] = Object.freeze(['GET', 'HEAD', 'OPTIONS'])

/**
 * The connection dropped and no answer came: the request may have reached the server. Retried for a
 * safe method only. A browser reports every lost connection as `ERR_NETWORK`.
 */
export const DROPPED_CODES: ReadonlySet<string> = new Set([
  'ERR_NETWORK', 'ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET', 'ConnectionClosed',
])

/**
 * The request ran out of time (axios's own timeout is `ECONNABORTED`). Never retried and never a
 * connection report: the caller's deadline is its verdict.
 */
export const TIMEOUT_CODES: ReadonlySet<string> = new Set(['ECONNABORTED', 'ETIMEDOUT', 'UND_ERR_HEADERS_TIMEOUT'])

/** The connection never carried the request: retried for any method. */
export const UNSENT_CODES: ReadonlySet<string> = new Set([
  'ECONNREFUSED', 'ConnectionRefused', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT',
])

/** No answer, and none will come by asking again: the name does not resolve. Never retried. */
export const UNREACHABLE_CODES: ReadonlySet<string> = new Set(['ENOTFOUND'])

/**
 * The statuses an answer without an app marker (no `X-Incident-ID`, no marshaled `ResilientError`, no
 * incident body) gets from the infrastructure in front of the app; it rejects as an
 * `ApiUnavailableError`. An answer — never retried.
 */
export const UNAVAILABLE_STATUSES: readonly number[] = Object.freeze([408, 502, 503, 504])
