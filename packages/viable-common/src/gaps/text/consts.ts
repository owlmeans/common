import type { GapCauseKind, GapKind } from '../types.js'

/** The most characters of a gap's title: one line of the card's gap list. */
export const GAP_TITLE_CHARS = 90

/** The most characters of a note written for a gap that has none. */
export const GAP_NOTE_CHARS = 300

/**
 * What produces a gap of each kind when nothing recorded its cause. A `failing-test` gap is read off its evidence first
 * (`gapTextHelper`): a test, the check in the running app — `finding` only when neither shows it.
 */
export const GAP_CAUSE_OF_KIND: Readonly<Record<GapKind, GapCauseKind>> = Object.freeze({
  conflict: 'design',
  capability: 'capability',
  'missing-artifact': 'unbuilt',
  'failing-test': 'finding',
  'decision-needed': 'decision',
  stall: 'circle',
})
