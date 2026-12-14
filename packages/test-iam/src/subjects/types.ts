import type { IamGrant, IamMember, IamMembershipInfo, IamSubject } from '@owlmeans/iam'
import type { OidcOrganizationClaim, OidcPermissionSetClaim } from '@owlmeans/oidc'
import type { IamMockClientRecord, IamMockGrantRecord, IamMockOrganizationRecord, IamMockPersona } from '../types.js'

/** The claims the provider answers for a subject. */
export interface IamMockClaims {
  sub: string
  username: string
  preferred_username: string
  email?: string
  email_verified?: boolean
  permissions?: OidcPermissionSetClaim[]
  organizations?: OidcOrganizationClaim[]
  [claim: string]: unknown
}

/** One organization a subject acts in for a client. */
export interface IamMockActing {
  organization: IamMockOrganizationRecord
  owner: boolean
  groups: string[]
  home: boolean
}

/** How the mock sees a persona through a client — the production subject rules, over records. */
export interface IamMockSubjects {
  /** A client whose subjects act in organizations of their own (`users` or `operators` tenancy). */
  isTenanted: (client: IamMockClientRecord) => boolean
  /** The pairwise subject of a persona for a client. */
  profileIdOf: (personaId: string, clientId: string) => string
  /** The persona behind a client's pairwise subject. */
  personaOf: (clientId: string, profileId: string) => IamMockPersona | null
  /**
   * The organizations a persona acts in for a client: a single-tenant client's owning organization,
   * or, for a tenanted one, every organization the persona belongs to — its home first.
   */
  actingOf: (personaId: string, client: IamMockClientRecord) => IamMockActing[]
  /** A direct grant record as the client's subject holds it (`entitySlug` when bound). */
  grantOf: (record: IamMockGrantRecord, profileId: string, clientId: string, entitySlug?: string) => IamGrant
  /** What a persona holds for a client: direct grants and class defaults, `entitySlug` on bound ones. */
  grantsOf: (personaId: string, client: IamMockClientRecord) => IamGrant[]
  /** The organization claim of one acting record — what a token's `organizations` lists. */
  claimOf: (item: IamMockActing) => OidcOrganizationClaim
  /** An organization claim without its key: a user's membership, a runtime organization. */
  membershipOf: (claim: OidcOrganizationClaim) => IamMembershipInfo
  /** The subject of a persona for a client; null for a missing or disabled persona or client. */
  resolve: (clientId: string, personaId: string) => IamSubject | null
  /** The claims of a subject for the granted scopes — bound sets and organizations only under `organizations`. */
  claimsOf: (subject: IamSubject, clientId: string, accountId: string, scope: string) => IamMockClaims
  /** The members of an organization as a client sees them. */
  membersOf: (organizationId: string, client: IamMockClientRecord) => IamMember[]
}
