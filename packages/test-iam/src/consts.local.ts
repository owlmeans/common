import {
  IamGrantError, IamGroupError, IamOrganizationError, IamPermissionError, IamUserError,
} from '@owlmeans/iam'
import type { IamMockDirectoryState } from './types.js'

/** The digest length of a pairwise subject — the identity store's. */
export const PROFILE_DIGEST_LENGTH = 22

/** The provider models whose records belong to a grant (`revokeByGrantId`). */
export const GRANTABLE_MODELS: readonly string[] = Object.freeze([
  'AccessToken', 'AuthorizationCode', 'RefreshToken', 'DeviceCode', 'BackchannelAuthenticationRequest',
])

/** The provider's client model — answered from the directory, never stored. */
export const CLIENT_MODEL = 'Client'

/** A bearer `Authorization` header. */
export const BEARER = /^Bearer\s+(\S+)$/i

/** The cookie keys and the RSA modulus of a fresh instance. */
export const COOKIE_KEY_COUNT = 2
export const RSA_MODULUS_LENGTH = 2048

/** The resource a definition is declared on when the caller names none — the provider's. */
export const DEFAULT_RESOURCE = 'Default Resource'

/** The sector every client's pairwise subject is computed in — never fetched. */
export const SECTOR_PATH = 'sector'

/** What every client may ask for — the integrated provider's allowlist. */
export const CLIENT_SCOPE = 'openid profile email offline_access permissions organizations'

/**
 * The mock's own pages load nothing. `form-action *`: a submission ends in a redirect to the relying
 * party, and a browser applies `form-action` to every redirect of the chain.
 */
export const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; form-action *; frame-ancestors 'none'"

/** The runtime route that lists every organization of a client — `@owlmeans/server-iam`'s. */
export const RUNTIME_ORGANIZATIONS_ALL = '/organizations/all'

/** `AuthForbidden` reason of a caller without the admin permission — the platform's. */
export const ADMIN_REFUSAL = 'permission'

/** The frontend service the interaction screen is addressed on — the mock's own port. */
export const IAM_MOCK_WEB = 'test-iam-web'

/** The provider's default lifetimes (seconds), stated so it does not warn about each one. */
export const TOKEN_TTL = Object.freeze({
  AccessToken: 3600,
  AuthorizationCode: 60,
  IdToken: 3600,
  RefreshToken: 14 * 24 * 3600,
  Interaction: 3600,
  Session: 14 * 24 * 3600,
  Grant: 14 * 24 * 3600,
})

/** A directory with nothing in it. */
export const EMPTY_DIRECTORY: IamMockDirectoryState = Object.freeze({
  clients: [], personas: [], organizations: [], memberships: [], definitions: [], grants: [],
})

/** The refusals the runtime API answers as a conflict — the platform's set. */
export const RUNTIME_REFUSALS: ReadonlySet<string> = new Set<string>([
  IamOrganizationError.typeName, IamGroupError.typeName, IamGrantError.typeName,
  IamPermissionError.typeName, IamUserError.typeName,
])

/** The style of the mock's own pages: the picker's buttons are large enough to touch. */
export const PAGE_STYLE = 'body{font-family:system-ui,sans-serif;margin:2rem auto;max-width:32rem;padding:0 1rem}'
  + 'ul{list-style:none;padding:0}li{margin:.5rem 0}button{font:inherit;min-height:2.75rem;padding:.5rem 1rem;cursor:pointer}'
  + '.persona{width:100%;text-align:left}.email{display:block;color:#555;font-size:.875rem;margin:.25rem 0 0 1rem}'

/**
 * The names a persona without one is given (F4.0-211b): a person's name, never its area's label ("My account") — a
 * screen that identifies people shows one, and a test asserting it must read as a person. Picked from the persona id,
 * the next free one when another persona already holds it.
 */
export const PERSON_NAMES: readonly string[] = Object.freeze([
  'Alex Morgan', 'Sam Rivera', 'Jordan Chen', 'Taylor Brooks', 'Casey Patel', 'Riley Novak', 'Jamie Larsen', 'Avery Okafor',
  'Quinn Silva', 'Drew Moreau', 'Robin Kowalski', 'Morgan Haddad', 'Kai Ito', 'Noa Weber', 'Eli Santos', 'Lee Andersen',
])
