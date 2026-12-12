/** What axios rejects a browser request with when navigation or an unload cancelled it. */
export const ABORTED_MESSAGE = 'Request aborted'

/** How often a server logs a retry of the same entrypoint at `warn`. */
export const RETRY_LOG_THROTTLE_MS = 60_000

/** How deep a transport error's `cause` chain is read for its code. */
export const CAUSE_DEPTH = 4
