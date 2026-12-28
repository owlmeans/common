import type { GapAnswer, GapAuthor, GapCauseKind, GapEditor, GapFixKind, GapHint, GapKind, GapStatus } from './types.js'

/** The shape version of a stored `gaps` document. */
export const CARD_GAPS_VERSION = 1

/** What a gap's id starts with. */
export const GAP_ID_PREFIX = 'G'

/** A gap's id: `G<n>`, unique in its card and never given twice. */
export const GAP_ID_PATTERN = '^G[0-9]+$'

/** Every {@link GapKind}, for a schema's `enum`. */
export const GAP_KINDS: readonly GapKind[] =
  Object.freeze(['conflict', 'capability', 'missing-artifact', 'failing-test', 'decision-needed', 'stall'])

/** Every {@link GapCauseKind}, for a schema's `enum`. */
export const GAP_CAUSE_KINDS: readonly GapCauseKind[] =
  Object.freeze(['finding', 'check', 'test', 'capability', 'design', 'unbuilt', 'outage', 'decision', 'circle'])

/** Every {@link GapStatus}, for a schema's `enum`. */
export const GAP_STATUSES: readonly GapStatus[] = Object.freeze(['open', 'fixed', 'waived'])

/** The statuses a gap may be removed in: what is fixed is done with; an open or a waived one is not. */
export const GAP_REMOVABLE_STATUSES: readonly GapStatus[] = Object.freeze(['fixed'])

/** Every {@link GapAuthor}, for a schema's `enum`. */
export const GAP_AUTHORS: readonly GapAuthor[] = Object.freeze(['engine', 'person'])

/** Every {@link GapEditor}, for a schema's `enum`. */
export const GAP_EDITORS: readonly GapEditor[] = Object.freeze(['person'])

/**
 * The open gap kinds that make a criterion `failing` rather than `blocked`: a test fails, and the
 * fix is code. Every other open gap needs a decision, an artifact or a capability first.
 */
export const GAP_FAILING_KINDS: readonly GapKind[] = Object.freeze(['failing-test'])

/** Every {@link GapFixKind}, for a schema's `enum`. */
export const GAP_FIX_KINDS: readonly GapFixKind[] =
  Object.freeze(['reenter', 'amend-criteria', 'amend-requirements', 'amend-design', 'waive'])

/** Every {@link GapAnswer}, for a schema's `enum`. */
export const GAP_ANSWERS: readonly GapAnswer[] = Object.freeze(['accept', 'waive', 'keep'])

/** What every question id of a gap starts with: `restore:<card>:<proposal>`, then the moment it was asked at. */
export const GAP_QUESTION_PREFIX = 'restore'

/** The answers that give a run work; `keep` leaves the gap where it is. */
export const GAP_ACTING_ANSWERS: readonly GapAnswer[] = Object.freeze(['accept', 'waive'])

/**
 * The fixes that change what a slice is built against: while such a question is open, the other fixes of its slice,
 * criterion or requirement wait for the answer — of its slice only when it changes what is there (a criterion it only
 * adds holds back nothing else). A waiver changes no code, so nothing waits for it.
 */
export const GAP_SHAPING_FIXES: readonly GapFixKind[] = Object.freeze(['amend-criteria', 'amend-requirements'])

/** Every {@link GapHint}, for a schema's `enum` and a tool's argument. */
export const GAP_HINTS: readonly GapHint[] = Object.freeze(['empty', 'outcome', 'place', 'actor', 'example', 'scope'])

/**
 * The fewest letters (`\p{L}`) a person's gap must hold in its note and proposed fix together to carry a meaning: below
 * it the gap is blank — hinted `empty` with no model asked (`gapInductionHelper.blank`).
 */
export const GAP_NOTE_MIN_LETTERS = 3
