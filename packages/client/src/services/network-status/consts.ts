/** Consecutive failed polls before the network status is `lost`. */
export const DEFAULT_POLL_FAILURE_LIMIT = 3

/** How long polls must keep failing before the network status is `lost`, in milliseconds. */
export const DEFAULT_POLL_OUTAGE_MS = 30_000

/** How long a `retry()` of a lost state waits for a report to settle it, in milliseconds. */
export const NETWORK_RETRY_WINDOW_MS = 15_000
