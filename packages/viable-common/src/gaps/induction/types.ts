import type { AcceptanceDocument } from '../../acceptance/types.js'
import type { CardGapsDocument, Gap } from '../types.js'

/**
 * The one reading of a person's gap that names no criterion, shared by the engine's restoration, the planning guard and
 * the web's Gaps tab. Such a gap is worked on as any other: through a temporary criterion induced from what it says —
 * stored in the acceptance document under the gap's own id and marked with it (`AcceptanceCriterion.gap`) — or, when it
 * says nothing testable, it is hinted with what the person should add (`GapInduction.hint`) and left to them; an edit of
 * its note or its proposed fix has it read again.
 */
export interface GapInductionHelper {
  /** The digest of what a gap says: its note and proposed fix, normalised (Unicode form, case, spacing) — FNV-1a, 8 hex digits. Pure. */
  digestOf: (gap: Pick<Gap, 'note' | 'proposedFix'>) => string
  /** The gap says nothing to work on: fewer than `GAP_NOTE_MIN_LETTERS` letters (`\p{L}`) in its note and proposed fix. */
  blank: (gap: Pick<Gap, 'note' | 'proposedFix'>) => boolean
  /** The id of the criterion induced from the gap `gapId`: the gap's own id, inside `flow` in a spec of flows (`F2.G3`). */
  idOf: (gapId: string, flow?: string) => string
  /** Whether `criterion` is the id induced from the gap `gapId` (`G3`, `<flow>.G3`). */
  isOwnId: (gapId: string, criterion: string) => boolean
  /** A person's gap that names no criterion, or only the one induced from it: the gaps a criterion is induced from. */
  own: (gap: Gap) => boolean
  /** Its hint stands: one is set and the gap still says what it said then — nothing to work on until the person edits it. */
  hinted: (gap: Gap) => boolean
  /**
   * The acceptance document without the induced criteria no gap needs any more, and their ids. One is needed while its
   * gap is open or fixed and that gap's induction names it, or while another open gap names it; a removed or a waived
   * gap needs none. The document is returned as it was when nothing is dropped. Pure.
   */
  retired: (acceptance: AcceptanceDocument, gaps: CardGapsDocument | null | undefined) => GapInductionRetired
}

/** What {@link GapInductionHelper.retired} leaves. */
export interface GapInductionRetired {
  document: AcceptanceDocument
  /** The induced criteria dropped, by id. */
  dropped: string[]
}
