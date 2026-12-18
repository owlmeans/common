import type { GapAuthor, GapKind, GapStatus } from './types.js'

/** The shape version of a stored `gaps` document. */
export const CARD_GAPS_VERSION = 1

/** A gap's id: `G<n>`, unique in its card. */
export const GAP_ID_PATTERN = '^G[0-9]+$'

/** Every {@link GapKind}, for a schema's `enum`. */
export const GAP_KINDS: readonly GapKind[] =
  Object.freeze(['conflict', 'capability', 'missing-artifact', 'failing-test', 'decision-needed', 'stall'])

/** Every {@link GapStatus}, for a schema's `enum`. */
export const GAP_STATUSES: readonly GapStatus[] = Object.freeze(['open', 'fixed', 'waived'])

/** Every {@link GapAuthor}, for a schema's `enum`. */
export const GAP_AUTHORS: readonly GapAuthor[] = Object.freeze(['engine', 'person'])

/**
 * The open gap kinds that make a criterion `failing` rather than `blocked`: a test fails, and the
 * fix is code. Every other open gap needs a decision, an artifact or a capability first.
 */
export const GAP_FAILING_KINDS: readonly GapKind[] = Object.freeze(['failing-test'])
