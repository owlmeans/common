import type {
  CardOutcomeStatus, RunGateVerdict, UnavailabilityReason, UnavailabilityRefKind, UnavailabilityRetryKind,
} from './types.js'

/** The shape version of a run's outcome. */
export const RUN_OUTCOME_VERSION = 1

/** Every {@link RunGateVerdict}, for a schema's `enum`. */
export const RUN_GATE_VERDICTS: readonly RunGateVerdict[] = Object.freeze(['pass', 'fail'])

/** Every {@link CardOutcomeStatus}, for a schema's `enum`. */
export const CARD_OUTCOME_STATUSES: readonly CardOutcomeStatus[] = Object.freeze(['passed', 'gaps', 'failed', 'not-built'])

/** Every {@link UnavailabilityRefKind}, for a schema's `enum`. */
export const UNAVAILABILITY_REF_KINDS: readonly UnavailabilityRefKind[] = Object.freeze(['material-reference', 'grant', 'probe'])

/** Every {@link UnavailabilityReason}, for a schema's `enum`. */
export const UNAVAILABILITY_REASONS: readonly UnavailabilityReason[] = Object.freeze([
  'private', 'not-found', 'refused', 'timeout', 'rate-limited', 'unreachable', 'confirmed-absent', 'local-adapter-broken',
])

/** Every {@link UnavailabilityRetryKind}, for a schema's `enum`. */
export const UNAVAILABILITY_RETRY_KINDS: readonly UnavailabilityRetryKind[] =
  Object.freeze(['credentials', 'source', 'grant', 'after', 'artifact-changed'])
