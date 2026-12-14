import type { IncomingHttpHeaders } from 'node:http'

/** What the mock reads from a raw request. */
export interface RequestUtils {
  /** A cookie's value from the `Cookie` header. */
  cookieOf: (headers: IncomingHttpHeaders, name: string) => string | undefined
  /** The bearer token of the `Authorization` header. */
  bearerOf: (headers: IncomingHttpHeaders) => string | undefined
  /** The query parameters of a raw request URL. */
  queryOf: (url: string | undefined) => URLSearchParams
}
