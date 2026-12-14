/** How the mock names subjects and organizations. */
export interface SubjectUtils {
  /**
   * The pairwise subject a client sees for an account: `<clientId>:<digest>` — the identity store's
   * own formula, so a target reads a mock subject exactly as a real one.
   */
  profileIdOf: (clientId: string, accountId: string) => string
  /** A display handle derived from the pairwise subject, never from the account. */
  usernameOf: (profileId: string) => string
  /** A persona id for an address seen for the first time (a member invited by e-mail). */
  personaIdOf: (email: string) => string
  /** A wire-safe organization slug from free text; at least three characters. */
  slugOf: (text: string) => string
  /** The frozen key of an organization record. */
  entityKeyOf: (organizationId: string) => string
}
