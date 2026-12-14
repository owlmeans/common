/** The probe ticket the platform writes beside a test api: its secret and when it stops admitting. */
export interface ProbeTicket {
  secret: string
  /** Epoch milliseconds. */
  expiresAt: number
}

/** Who a probe request claims to be. */
export interface ProbeClaimInput {
  /** A persona key (`owner`, `user`, …) or a whole probe profile id (`email-otp:probe-<key>`). */
  persona: string
  /** A probe organization (`probe`, `probe-other`, `probe-<x>`); `probe` when absent. */
  organization?: string
  /** Permission names, each optionally bound to one record (`<name>@<record id>`). */
  permissions?: readonly string[]
}

/** Builds the probe's `Authorization` header from the ticket a test api left. */
export interface ProbeHelper {
  /** The ticket's path: `VIABLE_TEST_PROBE_TICKET` (from `source`, `process.env` by default), or null. */
  ticketPath: (source?: { [name: string]: string | undefined }) => string | null
  /**
   * The ticket at `path`; null when there is no file, it is malformed, its secret is shorter than
   * the target admits, or it has expired by `now`.
   */
  readTicket: (path: string, now?: number) => ProbeTicket | null
  /** The profile id of a persona key — `email-otp:probe-<key>`; a probe profile id is kept as it is. */
  profileIdOf: (persona: string) => string
  /**
   * The KEY the test api gives a probe organization — `probekey` and the first 16 hex digits of the sha-256
   * of its slug, exactly as the template's probe derives it: what the organization column of every row a
   * persona of that organization writes holds (`probe` → `probekeyba9c736f19e7f60b`). Throws a `TypeError`
   * for a slug that is not a probe organization.
   */
  organizationKeyOf: (organization: string) => string
  /**
   * The header value: `Probe <secret> <profile id> <organization> <permissions|->`. Throws a
   * `TypeError` for a persona, organization or permission the wire cannot carry.
   */
  header: (claim: ProbeClaimInput, ticket: ProbeTicket) => string
}

/** A probe helper bound to one ticket path — the header of any persona without re-reading the path. */
export interface ProbeIdentity {
  /** The ticket's path. */
  readonly path: string
  /** The current ticket; throws `TestKitMisconfigured` when there is none or it expired. */
  ticket: () => ProbeTicket
  /** The header value for a claim, from the current ticket. */
  header: (claim: ProbeClaimInput) => string
}
