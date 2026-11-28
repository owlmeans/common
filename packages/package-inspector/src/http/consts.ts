/** The statuses a package source request retries. */
export const PACKAGE_HTTP_RETRY_STATUSES: readonly number[] = Object.freeze([429, 502, 503, 504])

/** The first backoff without a `retry-after`, in ms; it doubles per retry. */
export const PACKAGE_HTTP_RETRY_BACKOFF = 1_000

/** The longest single wait before a retry, in ms, whatever `retry-after` says. */
export const PACKAGE_HTTP_RETRY_MAX_WAIT = 10_000
