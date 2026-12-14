import type { IamService, IamSubject } from '@owlmeans/iam'
import type { FastifyInstance } from 'fastify'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Provider } from 'oidc-provider'
import type { IamMockDirectory } from '../directory/types.js'
import type { IamMockEventLog } from '../events/types.js'
import type { IamMockSubjects } from '../subjects/types.js'
import type { IamMockClientRecord } from '../types.js'

/** What the mock's routes work over. */
export interface IamMockRouteDeps {
  /** The provider — available once it is mounted. */
  provider: () => Provider
  directory: IamMockDirectory
  subjects: IamMockSubjects
  events: IamMockEventLog
  /** The service the runtime API acts through, as the platform's acts through `ctx.iam()`. */
  iam: IamService
  /** The unbound permission that lists every organization. */
  adminPermission: string
}

/** A Middie middleware. */
export interface IamMockMiddleware {
  (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void): void
}

/** The sign-in side: the persona picker and its auto-approval. */
export interface InteractionRoutes {
  /**
   * Middleware ahead of the provider: an authorization request whose `login_hint` or persona cookie
   * names another persona than the browser's session drops that session, so the request signs in as
   * the persona named instead of silently reusing the old one.
   */
  switching: IamMockMiddleware
  /** Mount `GET /interaction/:uid` on the server. */
  register: (server: FastifyInstance) => void
}

/** Who calls the runtime API, from the provider's own access token. */
export interface RuntimeScope {
  clientId: string
  accountId: string
  profileId: string
  subject: IamSubject
  client: IamMockClientRecord
  /** The organization (record id) that owns the client. */
  owner: string
}

/** The runtime IAM API (`IAM_RUNTIME_ROUTES` plus `/organizations/all`). */
export interface RuntimeRoutes {
  /** Mount the API under the runtime path. */
  register: (server: FastifyInstance) => void
}
