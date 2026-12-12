/** The one call a source adapter makes — `fetch`, or a stand-in a test injects. */
export interface PackageFetch {
  (url: string, init: RequestInit): Promise<Response>
}

export interface PackageHttpOptions {
  /** Default: the global `fetch`. */
  fetch?: PackageFetch
  /** Per request, headers and body. */
  timeoutMs: number
  userAgent: string
  /** Retries of a throttled or briefly unavailable request. */
  retries: number
  /** The error a failure throws, from `<label>:<cause>` — the adapter's own error class. */
  error: (message: string) => Error
  /** The log scope of its debug lines. Default `package-inspector:http`. */
  scope?: string
  /** The statuses retried. Default `PACKAGE_HTTP_RETRY_STATUSES`. */
  retryStatuses?: readonly number[]
  /** The first backoff without a `retry-after`, in ms; it doubles per retry. Default `PACKAGE_HTTP_RETRY_BACKOFF`. */
  backoffMs?: number
  /** The longest single wait before a retry, in ms. Default `PACKAGE_HTTP_RETRY_MAX_WAIT`. */
  maxWaitMs?: number
}

/** A request other than a plain JSON GET. */
export interface PackageHttpRequest {
  /** Default `GET`; `POST` sends `body` as JSON. */
  method?: 'GET' | 'POST'
  /** Serialised as JSON. */
  body?: unknown
  /** Headers added to (or replacing) the defaults. */
  headers?: Record<string, string>
}

/** A document read with a size cap. */
export interface PackageDocument<T> {
  /** The parsed document (`null` when a JSON one was cut at the cap), the text or the bytes read. */
  body: T | null
  /** Larger than the cap: the rest was never read. */
  truncated: boolean
}

/**
 * HTTP for package source adapters over an injected `fetch`: a timeout per request, a size cap per
 * answer, retries of throttled (429) and briefly unavailable (502–504) answers after the server's
 * `retry-after` (else a doubling backoff). A 404 is `null`; any other failure throws the adapter's
 * error with `<label>:<status|timeout|unreachable|malformed>`.
 */
export interface PackageHttp {
  /** The JSON document at `url`; `{ body: null, truncated: true }` past the cap. */
  json: <T>(url: string, label: string, maxBytes: number, request?: PackageHttpRequest) => Promise<PackageDocument<T> | null>
  /** The text at `url`, its first `maxBytes` when longer (`truncated`). */
  text: (url: string, label: string, maxBytes: number, request?: PackageHttpRequest) => Promise<PackageDocument<string> | null>
  /** The bytes at `url`; `{ body: null, truncated: true }` past the cap. */
  bytes: (url: string, label: string, maxBytes: number, request?: PackageHttpRequest) => Promise<PackageDocument<Uint8Array> | null>
}
