import { ResilientError } from '@owlmeans/error'
import { parseClientMarker } from './status/marker.js'
import { NETWORK_MARKER } from './status/consts.local.js'

export class ApiError extends ResilientError {
  public static override typeName = 'ApiError'

  constructor(message: string = 'error') {
    super(ApiError.typeName, `api:${message}`)
  }
}

/**
 * A request the peer answered with a failure.
 *
 * `status` is the HTTP status the marker in the message states (`api:client:crashed:<id>` is 500,
 * `api:client:auth:<id>` 401, `api:client:forbidden[:<id>]` 403, `api:client:status:<n>[:<id>]`
 * any other); `incidentId` is the server's correlation id when the marker carries one. Only
 * `type` and `message` survive a marshal, so both are rebuilt from the message in
 * `finalizeUnmarshal()`. No class of this family declares a static `httpStatus`: a server that
 * rethrows one answers 500, as before.
 */
export class ApiClientError extends ApiError {
  public static override typeName = 'ApiClientError'

  /** The HTTP status the peer answered with, when the message states one. */
  public status?: number

  constructor(message: string = 'error') {
    super(`client:${message}`)
    this.type = ApiClientError.typeName
    this.applyStatus()
  }

  protected applyStatus(): void {
    const marker = parseClientMarker(this.message)
    this.status = marker?.status
    if (marker?.incidentId != null) {
      this.incidentId ??= marker.incidentId
    }
  }

  override finalizeUnmarshal(): void {
    this.applyStatus()
  }
}

/** The peer answered 500. Marker `api:client:crashed:<incident id | error>`. */
export class ServerCrashedError extends ApiClientError {
  public static override typeName = `${ApiClientError.typeName}ServerCrashed`

  constructor(incidentId?: string) {
    super(`crashed:${incidentId ?? 'error'}`)
    this.type = ServerCrashedError.typeName
  }
}

/** The peer answered 401. Marker `api:client:auth:<incident id | error>`. */
export class ServerAuthError extends ApiClientError {
  public static override typeName = `${ApiClientError.typeName}ServerAuth`

  constructor(incidentId?: string) {
    super(`auth:${incidentId ?? 'error'}`)
    this.type = ServerAuthError.typeName
  }
}

/**
 * The peer answered any other non-2xx status with no typed error in the body — a production
 * incident id, a proxy's HTML page, a framework's JSON. Marker `api:client:status:<n>[:<id>]`.
 */
export class ApiStatusError extends ApiClientError {
  public static override typeName = `${ApiClientError.typeName}Status`

  /** The marker body: `<status>[:<incident id>]`. */
  static encode(status: number, incidentId?: string): string {
    return incidentId != null && incidentId !== '' ? `${status}:${incidentId}` : `${status}`
  }

  constructor(status: number, incidentId?: string)
  /** A marker body (`ApiStatusError.encode`) or a marshaled message — the error registry's path. */
  constructor(message: string)
  constructor(status: number | string = 'error', incidentId?: string) {
    super(`status:${typeof status === 'number' ? ApiStatusError.encode(status, incidentId) : status}`)
    this.type = ApiStatusError.typeName
  }
}

/**
 * The infrastructure in front of the peer — a proxy, a gateway, a balancer — answered 408, 502, 503
 * or 504 with nothing of the application's own: no `X-Incident-ID`, no marshaled error, no incident
 * body. The marker stays `api:client:status:<n>`, so `instanceof ApiStatusError` and
 * `apiStatusHelper.httpStatusOf` read it as before; `apiStatusHelper.isTransient` tells it apart.
 */
export class ApiUnavailableError extends ApiStatusError {
  public static override typeName = `${ApiStatusError.typeName}Unavailable`

  /** How many attempts the client made before giving up. */
  public attempts?: number

  /** The request was one tick of a poll (`request.poll`), skipped rather than failed. */
  public skipped?: boolean

  constructor(status: number)
  /** A marker body (`ApiStatusError.encode`) or a marshaled message — the error registry's path. */
  constructor(message: string)
  constructor(status: number | string = 'error') {
    super(typeof status === 'number' ? ApiStatusError.encode(status) : status)
    this.type = ApiUnavailableError.typeName
  }
}

/**
 * A request that got no answer at all — a refused or reset connection, a timeout, a host that does
 * not resolve, a browser's `ERR_NETWORK`. Marker `api:network:<CODE>`: the code stays in the message,
 * so a check by message (`/\bECONNREFUSED\b/`) still matches after a marshal; `code` keeps the
 * transport's own code (`ECONNABORTED` for axios's timeout) and `cause` the transport's error.
 * A caller's abort (`ERR_CANCELED`) and a browser's navigation abort ("Request aborted") are never
 * wrapped: they reject with axios's own error.
 */
export class ApiNetworkError extends ApiError {
  public static override typeName = 'ApiNetworkError'

  /** The transport's code — `ERR_NETWORK`, `ECONNREFUSED`, `ECONNRESET`, `ECONNABORTED`… */
  public code: string

  /** How many attempts the client made before giving up. */
  public attempts?: number

  /** The request was one tick of a poll (`request.poll`), skipped rather than failed. */
  public skipped?: boolean

  /** The transport's code; a marshaled message on the error registry's path. */
  constructor(code: string = 'error') {
    super(`network:${code}`)
    this.type = ApiNetworkError.typeName
    this.code = code
  }

  override finalizeUnmarshal(): void {
    const match = NETWORK_MARKER.exec(this.message)
    if (match != null) {
      this.code = match[1]
    }
  }
}

ResilientError.registerErrorClass(ApiError)
ResilientError.registerErrorClass(ApiClientError)
ResilientError.registerErrorClass(ServerCrashedError)
ResilientError.registerErrorClass(ServerAuthError)
ResilientError.registerErrorClass(ApiStatusError)
ResilientError.registerErrorClass(ApiUnavailableError)
ResilientError.registerErrorClass(ApiNetworkError)
