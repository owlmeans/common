import type { AppType, EntrypointReference } from '@owlmeans/context'
import type { BINARY_ANSWER, RouteProtocols, RouteMethod, STREAM_BODY } from './consts'

/** A built-in or package-owned transport identifier. */
export type RouteProtocol = RouteProtocols | (string & {})

export interface BasicRoute {
  type: AppType
  service?: string
  host?: string
  port?: number
  base?: string
  internalHost?: string
  internalPort?: number
}

/**
 * The plain, declarative half of a route — what a `route()` call produces and what an application
 * ships in its contract package. It is never rewritten: `path` stays the segment this route
 * contributes under its parent, and the address is worked out on demand against a context.
 */
export interface RouteDeclaration extends BasicRoute {
  alias: string
  path: string
  parent?: string
  default?: boolean
  method?: RouteMethod
  protocol?: RouteProtocol
  secure?: boolean
  /**
   * Transport-owned declaration data. The package defining `protocol` owns and validates it; for
   * the built-in HTTP protocol it is a {@link StreamBodyDeclaration} or nothing.
   */
  protocolOptions?: unknown
  /** How long a caller waits for an answer, in milliseconds, when the transport supports it. */
  timeout?: number
}

export interface CommonServiceRoute extends BasicRoute {
  home?: string
  service: string
  default?: boolean
}

export interface ResolvedServiceRoute extends CommonServiceRoute {
  host: string
}

/** Where a route actually answers, once its service has been picked. */
export interface RouteAddress {
  host: string
  port?: number
  base?: string
  secure: boolean
  protocol: RouteProtocol
}

/**
 * The model wrapping a declaration. It carries no resolution state of its own — every address
 * question is answered from the declaration plus the context that asks.
 */
export interface RouteModel {
  route: RouteDeclaration
}

export type RouteParent = string | EntrypointReference

export interface RouteOptions extends Omit<Partial<RouteDeclaration>, 'parent'> {
  /** A parent protocol is preferred in application declarations; strings remain adapter input. */
  parent?: RouteParent
}

/**
 * `protocolOptions` of an HTTP (`RouteProtocols.WEB`) route whose request body travels as raw bytes:
 * the server hands the handler the request stream unbuffered, the client sends a binary body as is.
 * Made with `streamBody()`.
 */
export interface StreamBodyDeclaration {
  readonly body: typeof STREAM_BODY
  /** The largest body accepted, in bytes; a larger one answers 413. */
  readonly maxBytes: number
  /** The accepted content types; any other answers 415. Defaults to `application/octet-stream`. */
  readonly types?: readonly string[]
}

/** What `streamBody()` is given. */
export interface StreamBodyOptions {
  maxBytes: number
  types?: readonly string[]
}

/** A streamed body as the transports read it — `streamBodyOf(route)` — with the default type filled in. */
export interface StreamBody {
  readonly maxBytes: number
  /** Never empty; the first one is what a client sends a binary body as when the call names none. */
  readonly types: readonly string[]
}

/**
 * `protocolOptions` of an HTTP (`RouteProtocols.WEB`) route whose successful answer is raw bytes: the client hands the
 * caller a `Uint8Array` instead of reading the answer as JSON or text. Made with `binaryAnswer()`; a route with a streamed
 * body as well spreads both: `{ ...streamBody({ maxBytes }), ...binaryAnswer() }`.
 */
export interface BinaryAnswerDeclaration {
  readonly answer: typeof BINARY_ANSWER
}
