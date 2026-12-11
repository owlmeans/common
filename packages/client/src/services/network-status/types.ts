import type { LazyService } from '@owlmeans/context'
import type { NetworkStatusReporter } from '@owlmeans/api'

/**
 * How the connection looks from the calls an app makes: `online`; `unstable` while calls are being
 * retried or a poll was skipped; `lost` once retries ran out or polls kept failing.
 */
export type NetworkState = 'online' | 'unstable' | 'lost'

/**
 * Why the connection looks unstable, the worst since the last answer: `failed` — a call lost its
 * connection and was NOT repeated (a POST that may have gone through); `retrying` — calls are being
 * repeated; `waiting` — a poll was skipped or the browser went offline, and the next tick asks again.
 */
export type NetworkCause = 'failed' | 'retrying' | 'waiting'

/** The network status's slice of `cfg.http`. */
export interface NetworkStatusSettings {
  /** Consecutive failed polls before the state is `lost` (default 3). */
  pollFailureLimit?: number
  /**
   * How long polls must have kept failing before the state is `lost`, in milliseconds (default
   * 30000) — so a one-second poll cannot raise a blocking prompt over a three-second blip.
   */
  pollOutageMs?: number
}

/** Construction options of the service — what a test or a host may tune beyond `cfg.http`. */
export interface NetworkStatusOptions {
  /** How long `retry()` may wait for the next report to settle a lost state, in ms (default 15000). */
  retryWindowMs?: number
  /** The clock the poll outage is measured with (default `Date.now`). */
  now?: () => number
}

export interface NetworkStatusListener {
  (state: NetworkState, retrying: boolean, cause: NetworkCause | null): void
}

/**
 * The api client's network status: every call reports into it (`NetworkStatusReporter`), and a UI
 * reads one state from it. Registered under `API_NETWORK_STATUS` by `appendNetworkStatus`.
 */
export interface NetworkStatusService extends LazyService, NetworkStatusReporter {
  /** The current state; `online` until something fails. */
  state: () => NetworkState
  /** `true` from a `retry()` of a lost state until the next report settles it (or the window ends). */
  retrying: () => boolean
  /** Why it is not `online` — the worst cause since the last answer; `null` while `online`. */
  cause: () => NetworkCause | null
  /** Called on every change of the state, of `retrying` or of the cause; answers the unsubscribe. */
  subscribe: (listener: NetworkStatusListener) => () => void
  /**
   * Ask again — a "Try again" press, the browser coming back `online`. With `onRetry` listeners
   * (pollers) they run now and a lost state stays `lost` with `retrying` until the next report
   * settles it; without any, nothing is left to ask and the state is `online` at once.
   */
  retry: () => void
  /** Run `listener` on every `retry()`; answers the unsubscribe. */
  onRetry: (listener: () => void) => () => void
}

export interface NetworkStatusServiceAppend {
  networkStatus: () => NetworkStatusService
}
