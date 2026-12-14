import type { IamRuntimeClient } from '@owlmeans/server-iam'
import type { Context, OidcClientAdapter, OidcTokenSet } from '@owlmeans/server-oidc-rp'

/** A cookie-keeping HTTP client that never follows a redirect by itself. */
export interface HttpAgent {
  get: (url: string) => Promise<Response>
  post: (url: string, form: Record<string, string>) => Promise<Response>
  cookie: (name: string) => string | undefined
  setCookie: (name: string, value: string) => void
  /**
   * Follow redirects from `url` until one points at `stopAt` (answered as `callback`) or a response is
   * not a redirect (answered as `response` with its body).
   */
  follow: (url: string, stopAt: string) => Promise<FollowResult>
}

export interface FollowResult {
  callback?: URL
  response?: Response
  body?: string
  /** The last URL requested. */
  url: string
}

/** What one authorization asks for. */
export interface AuthorizeOptions {
  scope?: string
  loginHint?: string
  prompt?: string
}

/** One completed code flow. */
export interface SignedIn {
  tokens: OidcTokenSet
  /** The id_token's payload. */
  claims: Record<string, unknown>
}

/** A relying party built from the real `@owlmeans/server-oidc-rp` client service, pointed at the mock. */
export interface RelyingParty {
  context: Context
  client: (clientId: string) => Promise<OidcClientAdapter>
  /** Start an authorization (PKCE) and answer its URL and verifier. */
  authorizationOf: (clientId: string, opts?: AuthorizeOptions) => Promise<{ url: string, verifier: string }>
  /** The whole code flow over HTTP; the agent keeps the browser's cookies across calls. */
  signIn: (agent: HttpAgent, clientId: string, opts?: AuthorizeOptions) => Promise<SignedIn>
  /** Exchange a callback for tokens. */
  exchange: (clientId: string, callback: URL, verifier: string) => Promise<SignedIn>
  /** The runtime IAM client of a session holding this provider access token. */
  runtimeOf: (clientId: string, accessToken: string) => Promise<IamRuntimeClient>
}
