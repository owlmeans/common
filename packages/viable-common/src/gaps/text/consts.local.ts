import type { EvidenceKind } from '../../acceptance/types.js'
import { TARGET_VERIFY_DIR } from '../../integrity/consts.js'
import type { GapStatus } from '../types.js'

/** The evidence whose excerpt is written as a sentence; a test's, a probe's or a compiler's is its raw output. */
export const GAP_TOLD_EVIDENCE: readonly EvidenceKind[] = Object.freeze(['finding', 'exploration', 'judge', 'person'])

/** The note of a gap nobody wrote one for: the state it is in — true whatever was tried on it, and no copy of its evidence. */
export const GAP_STATE_NOTE: Readonly<Record<GapStatus, string>> = Object.freeze({
  open: 'Still open after the last check.',
  fixed: 'Fixed: nothing is left to do about it.',
  waived: 'Waived: nothing is done about it.',
})

/** The note of a gap nothing shows. */
export const GAP_NO_EVIDENCE_NOTE = 'No evidence was recorded for this gap.'

/**
 * The notes `gapTextHelper` fills in. A stored one is nobody's words: read again, it says the state of that moment — a
 * gap that was stored while it was open is not told as open once it is fixed.
 */
export const GAP_FILLED_NOTES: readonly string[] = Object.freeze([...Object.values(GAP_STATE_NOTE), GAP_NO_EVIDENCE_NOTE])

/** What a note filled in before opened with: the file of a check's record, which a person cannot open. */
export const GAP_NOTE_RECORD = new RegExp(`^\\s*Seen in ${TARGET_VERIFY_DIR.replace('.', '\\.')}/[^\\n]*?(?::[ \\t]+|\\.?(?=\\n|$)\\s*)`)
