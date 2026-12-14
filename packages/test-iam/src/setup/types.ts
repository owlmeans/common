import type { IamClientConfig } from '@owlmeans/iam'
import type { IamMockPersona } from '../types.js'

/**
 * One persona as a test kit derives it from a project's structure — the kit's `TestPersona`
 * (`@owlmeans/viable-test-kit`) is one as it is.
 */
export interface IamMockPersonaSource {
  /** The persona's id: its `login_hint` and cookie value. */
  key: string
  /** What the picker's button reads. */
  label: string
  /** Default `<key>@<emailDomain>`. */
  email?: string
  name?: string
  /** The app it signs in to. */
  app?: string
  /** Its organization as the source names it; absent: the client's own ({@link IamMockPersonasOptions.entity}). */
  organization?: string
  /** Permission names it holds for every client. */
  permissions?: readonly string[]
  /** `false` for a guest: no persona is made for it. */
  signedIn?: boolean
}

/** How {@link IamMockSetupHelper.personasOf} places the personas. */
export interface IamMockPersonasOptions {
  /** The client's own organization (`entityId` of its registration). */
  entity: string
  /** A source organization → the mock's (a kit's `probe` → `entity`); an unmapped one is kept as named. */
  organizations?: Readonly<Record<string, string>>
  /** The persona keys that own their organization; default `[IAM_MOCK_OWNER_PERSONA]`. */
  owners?: readonly string[]
  /** Default `IAM_MOCK_PERSONA_EMAIL_DOMAIN`. */
  emailDomain?: string
}

/** A client's tenancy flags, as a project's metadata or a client config holds them. */
export interface IamMockTenancy {
  users?: boolean
  operators?: boolean
}

/**
 * What a host derives from a generated project to open the mock for it: personas per area kind, the
 * client's redirect URIs per app mount, its tenancy config and the target's `IAM_TENANCY`. Generic:
 * the inputs are plain values, so test-iam depends on no project contract.
 */
export interface IamMockSetupHelper {
  /** The mock personas of the signed-in sources, in their order; owners own their organization. */
  personasOf: (sources: readonly IamMockPersonaSource[], opts: IamMockPersonasOptions) => IamMockPersona[]
  /**
   * The redirect URIs of one client serving apps under `mounts` on each web origin — the platform's
   * list: the origin and its callback, then every non-empty mount and its callback. Deduplicated.
   */
  redirectUrisOf: (webs: readonly string[], mounts?: readonly string[], callbackPath?: string) => string[]
  /** The client config of the tenancy flags that are on; undefined when none is. */
  clientConfigOf: (tenancy?: IamMockTenancy | null) => IamClientConfig | undefined
  /** `{ IAM_TENANCY: 'users,operators' }` for the flags that are on; empty when none is. */
  tenancyEnvOf: (tenancy?: IamMockTenancy | null) => Record<string, string>
}
