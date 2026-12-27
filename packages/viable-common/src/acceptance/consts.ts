import { APP_NAME_PATTERN } from '../topology/apps/consts.js'
import type {
  CriterionKind, CriterionOrigin, CriterionStatus, EvidenceKind, EvidenceVerdict, VerifyMethod,
} from './types.js'

/** The shape version of a stored `acceptance` document. */
export const ACCEPTANCE_VERSION = 1

/** The one flow of a story card: its criteria are `C<n>`, with no flow prefix. */
export const ACCEPTANCE_STORY_FLOW = 'F1'

/** The pseudo-flow of a monolithic spec's cross-flow rules: criteria `X.C<m>`. */
export const ACCEPTANCE_CROSS_FLOW = 'X'

/** A flow id's alternatives, unanchored: `F<n>`, the cross-flow `X`, or an app's name (`APP_NAME_PATTERN`'s body). */
const FLOW_ID = `F[0-9]+|${ACCEPTANCE_CROSS_FLOW}|${APP_NAME_PATTERN.source.replace(/^\^|\$$/g, '')}`

/** A flow's id: `F<n>`, the cross-flow `X`, or an app's name (its own criteria). */
export const ACCEPTANCE_FLOW_ID_PATTERN = `^(?:${FLOW_ID})$`

/**
 * What an induced criterion's id starts with after its flow: the id of the person's gap it was induced from (`G3`,
 * `F2.G3`) — a gap id is never given twice, so neither is it; it raises no `C<n>` mark (`acceptanceIdHelper`).
 */
export const ACCEPTANCE_INDUCED_PREFIX = 'G'

/**
 * A criterion's id: `C<n>` on a story card; `F<n>.C<m>`, `X.C<m>` or `<app>.C<m>` in a monolithic spec; an induced
 * criterion carries its gap's id in place of `C<n>` (`G<n>`, `F<n>.G<n>` — `AcceptanceCriterion.gap`).
 */
export const ACCEPTANCE_CRITERION_ID_PATTERN = `^(?:(?:${FLOW_ID})\\.)?(?:C|${ACCEPTANCE_INDUCED_PREFIX})[0-9]+$`

/** Every {@link CriterionKind}, for a schema's `enum`. */
export const CRITERION_KINDS: readonly CriterionKind[] = Object.freeze(['rule', 'api', 'ui', 'integration'])

/** Every {@link VerifyMethod}, for a schema's `enum`. */
export const VERIFY_METHODS: readonly VerifyMethod[] = Object.freeze(['unit', 'integration', 'e2e', 'exploration', 'manual'])

/** Every {@link CriterionStatus}, for a schema's `enum`. */
export const CRITERION_STATUSES: readonly CriterionStatus[] =
  Object.freeze(['unverified', 'passing', 'failing', 'blocked', 'waived'])

/** Every {@link CriterionOrigin}, for a schema's `enum`. */
export const CRITERION_ORIGINS: readonly CriterionOrigin[] = Object.freeze(['analyst', 'design', 'person', 'restore'])

/** Every {@link EvidenceKind}, for a schema's `enum`. */
export const EVIDENCE_KINDS: readonly EvidenceKind[] =
  Object.freeze(['test', 'exploration', 'probe', 'diagnostic', 'finding', 'judge', 'person'])

/** Every {@link EvidenceVerdict}, for a schema's `enum`. */
export const EVIDENCE_VERDICTS: readonly EvidenceVerdict[] = Object.freeze(['pass', 'fail', 'blocked'])

/** The statuses a card's outcome counts as met (gate G3): proven, or accepted unmet by the person. */
export const CRITERION_MET_STATUSES: readonly CriterionStatus[] = Object.freeze(['passing', 'waived'])
