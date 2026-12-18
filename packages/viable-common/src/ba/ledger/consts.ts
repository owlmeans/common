import type {
  LedgerPlacementKind, LedgerRowStatus, RequirementDecisionAuthor, RequirementDecisionKind,
} from './types.js'

/** The shape version of a requirement ledger and of the `ledger` document's snapshot. */
export const REQUIREMENT_LEDGER_VERSION = 1

/** Every {@link RequirementDecisionKind}, for a schema's `enum`. */
export const REQUIREMENT_DECISION_KINDS: readonly RequirementDecisionKind[] = Object.freeze(['not-planned', 'withdrawn', 'waived'])

/** Every {@link RequirementDecisionAuthor}, for a schema's `enum`. */
export const REQUIREMENT_DECISION_AUTHORS: readonly RequirementDecisionAuthor[] = Object.freeze(['person', 'analyst'])

/** Every {@link LedgerPlacementKind}, for a schema's `enum`. */
export const LEDGER_PLACEMENT_KINDS: readonly LedgerPlacementKind[] =
  Object.freeze(['story', 'flow', 'rule', 'sub-spec', 'platform'])

/** Every {@link LedgerRowStatus}, for a schema's `enum`. */
export const LEDGER_ROW_STATUSES: readonly LedgerRowStatus[] = Object.freeze([
  'open', 'placed', 'specified', 'designed', 'verified', 'gap', 'not-planned', 'withdrawn', 'waived',
])
