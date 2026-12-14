import type { ClientConfig, ClientContext } from '@owlmeans/client-context'
import type {
  CallArguments, EntrypointProtocolDeclaration, EntrypointTree, RequestOf, ResponseOf,
} from '@owlmeans/entrypoint'
import type { TestStackApp } from '@owlmeans/viable-common'
import type { TestPersona } from '../personas/types.js'
import type { ProbeIdentity } from '../probe/types.js'

/** Who a client acts as, beyond the persona itself. */
export interface TestApiAsOptions {
  /**
   * The app whose api EVERY call goes to. Absent, the client's app is the persona's, else the stack's first (`main`),
   * and a call of a protocol given for exactly one other app (`use(trees, app)`) goes to that app's api instead — as
   * the same persona, organization and permissions.
   */
  app?: string
  /** The probe organization; the persona's, else `probe`. */
  organization?: string
  /** The permission names; the persona's, else none. */
  permissions?: readonly string[]
}

/** A client of one app's api acting as one persona (or as a guest). */
export interface TestApiClient {
  /** The persona key; null for a guest. */
  readonly persona: string | null
  /**
   * The client's app — where its calls go, except, when no `app` was given, a call of a protocol given for exactly one
   * other app, which goes to that app's api.
   */
  readonly app: string
  /** The probe organization the calls act in (`probe`, `probe-other`, …); null for a guest. */
  readonly organization: string | null
  /**
   * That organization's KEY as the test api derives it — what the organization column of a row this
   * client's calls write holds; null for a guest.
   */
  readonly organizationKey: string | null
  /**
   * Call a protocol of the project — typed by its declaration. Rejects as the client entrypoint
   * does for a refused call (its message naming the method, the address, the alias, the persona and
   * the app the call went to); throws `TestKitMisconfigured` for a protocol the kit was not given.
   */
  call: <Protocol extends EntrypointProtocolDeclaration>(
    protocol: Protocol, ...args: CallArguments<RequestOf<Protocol>>
  ) => Promise<ResponseOf<Protocol>>
  /** The client context behind the calls, built on first use. */
  context: () => Promise<ClientContext<ClientConfig>>
}

export interface TestApiKitOptions {
  /** The test stack's apps; read when a client is built. */
  apps: () => readonly TestStackApp[]
  /** The probe identity a signed-in persona's calls carry; read when a call is made. */
  probe: () => ProbeIdentity | null
  /** The project's personas, to resolve a persona named by key. */
  personas: () => readonly TestPersona[]
  /** Protocol trees bound in every client from the start. */
  protocols?: EntrypointTree | readonly EntrypointTree[]
}

/**
 * Calls the project's own api by its protocol declarations (`sources/common/src/entrypoints.ts`),
 * through the same client-entrypoint composition its web uses, authenticated as a persona by the
 * probe header.
 */
export interface TestApiKit {
  /**
   * Add protocol trees for the clients built after this — of one app, or every app when absent. With an app, each
   * declaration of the trees is recorded as that app's, by the declaration object (two apps' trees may reuse an alias):
   * a client given no `app` calls a declaration recorded for exactly one other app on that app's api. A tree added
   * without an app records nothing and erases no app recorded before.
   */
  use: (protocols: EntrypointTree | readonly EntrypointTree[], app?: string) => void
  /**
   * A client acting as a persona — a `TestPersona`, a key of the kit's personas, or any key (then
   * organization `probe` and the permissions given). A persona that is not signed in acts as a guest.
   */
  as: (persona: string | TestPersona, opts?: TestApiAsOptions) => TestApiClient
  /** A client with no authentication. */
  guest: (opts?: Pick<TestApiAsOptions, 'app'>) => TestApiClient
  /** The KEY of a probe organization (`probe` when absent), as the test api derives it. */
  organizationKeyOf: (organization?: string) => string
}
