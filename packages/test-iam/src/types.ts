import type { IamClientConfig, IamPermissionArgs, IamPermissionDefinition, IamService } from '@owlmeans/iam'

/** One person the mock signs in. Personas are the provider's accounts. */
export interface IamMockPersona {
  /** Stable key: the account the provider's session names, the `login_hint` and the persona cookie value. */
  id: string
  /** What the picker's button reads — the persona's accessible name. */
  label: string
  email: string
  /** The name claimed under the `profile` scope; the label when absent. */
  name?: string
  /**
   * The organization (slug) the persona belongs to and, in a tenanted client, starts in. Absent: a
   * personal organization of its own (`personal-<id>`), which it owns.
   */
  organization?: string
  /** The persona owns {@link IamMockPersona.organization}. */
  owner?: boolean
  /** Its groups (roles) in {@link IamMockPersona.organization}. */
  groups?: string[]
  /** Further organizations it belongs to. */
  memberships?: IamMockMembership[]
  /** What it is granted directly; a bare string is a blanket grant for every client. */
  permissions?: (string | IamMockPermissionGrant)[]
  /** Every client refuses a disabled persona: its sign-in ends in `access_denied`. */
  disabled?: boolean
  /** The app it signs in to — carried into its sign-in identity ({@link IamMockIdentity.app}). */
  app?: string
}

/** One organization a persona belongs to besides its own. */
export interface IamMockMembership {
  /** The organization's slug. */
  organization: string
  owner?: boolean
  groups?: string[]
}

/** One direct grant of a persona. */
export interface IamMockPermissionGrant {
  permission: string
  /** Only for this client; for every client when absent. */
  client?: string
  /**
   * Bound to this organization (slug). Absent: unbound — unless the client declares the permission
   * entity-scoped, then bound to the organization the persona starts in.
   */
  organization?: string
  /** Resource-scoped: only these resource ids. */
  resources?: string[]
}

/** How a relying party is registered with the mock. */
export interface IamMockClientOptions {
  redirectUris: string[]
  /** The organization (slug) that owns the client: a single-tenant client's subjects act in it. */
  entityId: string
  /** Generated when absent. */
  secret?: string
  /** Where end-session may send the browser back to. */
  postLogoutRedirectUris?: string[]
  /** Tenancy: `users` or `operators` turns it on, and the client may ask for the `organizations` scope. */
  config?: IamClientConfig
}

/** A client given to {@link startIamMock} up front. */
export interface IamMockClientInput extends IamMockClientOptions {
  id: string
}

/** What a registration answers. */
export interface IamMockClientCredentials {
  clientId: string
  secret: string
}

/** A registered client as the mock keeps it. */
export interface IamMockClientRecord {
  id: string
  secret: string
  redirectUris: string[]
  postLogoutRedirectUris: string[]
  /** The owning organization's record id. */
  entityId: string
  config?: IamClientConfig
  /** What a claim without provisioning reserved the id for. */
  claimant?: string
  /** False for a bare reservation (`claimClient`): such a client signs nobody in. */
  provisioned: boolean
}

/** An organization as the mock keeps it. */
export interface IamMockOrganizationRecord {
  /** The stable record id — never on the wire. */
  id: string
  /** The renameable name on the wire. */
  entitySlug: string
  /** The frozen key the `organizations` claim carries. */
  entityKey: string
  title?: string
}

/** A persona's place in an organization. */
export interface IamMockMembershipRecord {
  persona: string
  /** The organization's record id. */
  organization: string
  owner: boolean
  groups: string[]
  /** The organization the persona starts in. */
  home?: boolean
}

/** A direct grant as the mock keeps it. */
export interface IamMockGrantRecord {
  persona: string
  /** Every client when absent. */
  clientId?: string
  permission: string
  /** Bound to this organization (record id). */
  organization?: string
  resources?: string[]
}

/** A permission definition of one client. */
export interface IamMockDefinitionRecord {
  clientId: string
  definition: IamPermissionDefinition
}

/** Everything the mock knows about people, organizations, clients and permissions. */
export interface IamMockDirectoryState {
  clients: IamMockClientRecord[]
  personas: IamMockPersona[]
  organizations: IamMockOrganizationRecord[]
  memberships: IamMockMembershipRecord[]
  definitions: IamMockDefinitionRecord[]
  grants: IamMockGrantRecord[]
}

/** One stored provider record (a session, a grant, a token, an interaction …). */
export interface IamMockStoreEntry {
  payload: Record<string, unknown>
  /** Epoch milliseconds; never expires when absent. */
  expiresAt?: number
}

/** The provider's records, by model name, then by id. */
export interface IamMockStoreState {
  [model: string]: Record<string, IamMockStoreEntry>
}

/** The keys a restored instance must share with the one that saved the state. */
export interface IamMockKeys {
  /** The RS256 signing key, PKCS#8 PEM. */
  signing: string
  /** The cookie signing keys. */
  cookies: string[]
}

/**
 * Everything an instance needs to carry on where another stopped: a second instance started from it
 * on the same port honours every token, session and grant the first one issued.
 */
export interface IamMockState {
  version: number
  /** The issuer the state was saved under; tokens are bound to it, so a restore keeps the port. */
  issuer: string
  keys: IamMockKeys
  directory: IamMockDirectoryState
  store: IamMockStoreState
  events: IamMockEvent[]
  /**
   * The permission that lists every organization of a client, as the saving instance ran with it — a
   * restore that names none keeps it.
   */
  adminPermission?: string
}

// Kept as a type: a closed union of event names.
/** What an {@link IamMockEvent} records. */
export type IamMockEventKind =
  | 'picker' | 'sign-in' | 'refused' | 'cancelled' | 'token' | 'end-session' | 'runtime'

/** One thing that happened at the mock. */
export interface IamMockEvent {
  /** ISO timestamp. */
  at: string
  kind: IamMockEventKind
  persona?: string
  clientId?: string
  /** How a sign-in was decided (`login_hint`, `cookie`, `picker`, `session`), a runtime route, a reason. */
  detail?: string
}

/** A cookie as a browser automation library takes it. */
export interface IamMockCookie {
  name: string
  value: string
  domain: string
  path: string
  /** `-1`: a session cookie. */
  expires: number
  httpOnly: boolean
  secure: boolean
  sameSite: 'Lax'
}

/** The one persona cookie a test kit sets before a sign-in: on the mock's own origin. */
export interface IamMockIdentityCookie {
  name: string
  value: string
  /** The mock's origin — cookies ignore ports, so it reaches the issuer and the interaction screen. */
  url: string
}

/**
 * How a browser signs in as one persona without the picker. Its `persona`, `label`, `issuer`,
 * `loginHint`, `cookie` and `app` are the test kit's `TestIdentity` (`@owlmeans/viable-common`), so a
 * list of these is the `VIABLE_TEST_IDENTITIES` file as it is; `email` and `cookies` serve a browser
 * driven directly.
 */
export interface IamMockIdentity {
  persona: string
  label: string
  email: string
  /** The persona's name as its profile claims it — the label when it has none. */
  name: string
  /** The OIDC issuer: a test kit adds the `login_hint` only to the authorization requests sent to it. */
  issuer: string
  /** The `login_hint` that approves an authorization request for this persona. */
  loginHint: string
  /** The persona cookie on the mock's origin. */
  cookie: IamMockIdentityCookie
  /** The persona cookie on the issuer's host and on each web origin's host, as a browser library adds them. */
  cookies: IamMockCookie[]
  /** The app it signs in to, when the persona names one. */
  app?: string
}

/** The clients of a running mock. */
export interface IamMockClients {
  /** Register (or update) a relying party; the secret stays when it is not passed again. */
  register: (id: string, opts: IamMockClientOptions) => Promise<IamMockClientCredentials>
  get: (id: string) => IamMockClientRecord | null
  list: () => IamMockClientRecord[]
}

/** The permission definitions of a running mock. */
export interface IamMockPermissions {
  /** Declare a permission of a client and answer its name (`resource` or `resource--action`). */
  register: (clientId: string, resource: string, args?: IamPermissionArgs) => string
  list: (clientId: string) => IamPermissionDefinition[]
}

/** The personas of a running mock. */
export interface IamMockPersonas {
  /** Add a persona, or replace the one with the same id (its memberships and grants included). */
  add: (persona: IamMockPersona) => void
  /** A persona by id or e-mail. */
  get: (idOrEmail: string) => IamMockPersona | null
  list: () => IamMockPersona[]
  /** The pairwise subject (`profileId`) the client sees for the persona. */
  subjectOf: (personaId: string, clientId: string) => string
}

/** A running IAM mock. */
export interface IamMock {
  /** `http://127.0.0.1:<port>`. */
  origin: string
  /** The OIDC issuer, `<origin>/oidc`. */
  issuer: string
  /** The runtime IAM API's base, advertised in discovery as `owlmeans_iam_api`. */
  runtimeBase: string
  clients: IamMockClients
  permissions: IamMockPermissions
  personas: IamMockPersonas
  /**
   * An `IamService` over the mock's own records — what an engine provisions through
   * (`ensureClient`, `ensurePermission`, `listPermissions`, grants, users, organizations). What the
   * mock does not model throws `IamUnsupported`.
   */
  iamService: (alias?: string) => IamService
  /** Each persona's sign-in identity; `webOrigins` adds their hosts to the persona cookie's. */
  identities: (webOrigins?: string[]) => IamMockIdentity[]
  /** What happened, oldest first. */
  events: () => IamMockEvent[]
  /** A snapshot to start a later instance from. */
  save: () => IamMockState
  /** Stop listening. Idempotent. */
  stop: () => Promise<void>
}

/** An organization {@link IamMockOptions.organizations} holds from the start. */
export interface IamMockOrganizationInput {
  id: string
  title?: string
  /** Its frozen key; derived from the id when absent. */
  entityKey?: string
}

/** How {@link startIamMock} starts. */
export interface IamMockOptions {
  /** The loopback port; a restored state needs the port it was saved under. */
  port: number
  state?: IamMockState
  personas?: IamMockPersona[]
  clients?: IamMockClientInput[]
  /**
   * Organizations held from the start, before the personas: each with the frozen key its `organizations` claim
   * carries when given (a test host aligning a persona's signed-in organization with its probe organization's key).
   * An organization a restored state already holds keeps its key.
   */
  organizations?: IamMockOrganizationInput[]
  /**
   * The unbound permission whose holder may list every organization of a client
   * (`GET <runtime>/organizations/all`). Absent: the restored state's, else `IAM_MOCK_ADMIN_PERMISSION`
   * (`project--admin`, the platform's marker). Saved with the state.
   */
  adminPermission?: string
}

/** Starts an IAM mock. */
export interface StartIamMock {
  (opts: IamMockOptions): Promise<IamMock>
}
