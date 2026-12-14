import type { AcceptanceSliceIssueKind } from './types.js'

/** A flow that is a slice of the build: `F<n>` (a story card's one flow is `F1`). */
export const ACCEPTANCE_SLICE_FLOW_PATTERN = '^F[0-9]+$'

/** Every {@link AcceptanceSliceIssueKind}, for a schema's `enum`. */
export const ACCEPTANCE_SLICE_ISSUE_KINDS: readonly AcceptanceSliceIssueKind[] = Object.freeze(['cycle', 'dangling'])
