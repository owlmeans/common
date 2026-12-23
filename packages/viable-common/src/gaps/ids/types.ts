import type { CardGapsDocument, Gap } from '../types.js'

/**
 * The one rule for a card's gap ids and for what may be removed from its gaps, shared by every writer (the web's
 * editor, the planning guard, the engine's port): an id once given is never given again — run rows and reports name
 * gaps by id — and only a fixed gap is ever removed.
 */
export interface GapIdHelper {
  /** The number of a `G<n>` id; `0` for any other text. */
  numberOf: (id: string) => number
  /** The highest number the document ever gave: its `issued`, raised to every id it holds and every `taken` one. Pure. */
  issuedOf: (document: GapIdSource | null | undefined, taken?: readonly string[]) => number
  /** The id the next gap gets, `G<n>`, past everything given. Pure: nothing is recorded (`carry` does). */
  nextId: (document: GapIdSource | null | undefined, taken?: readonly string[]) => string
  /**
   * The next version of a document with every id given so far kept: call it on every write that changes its gaps.
   * `issued` is written only where the gaps held no longer say it (the highest one was removed). Pure.
   */
  carry: (previous: CardGapsDocument | null | undefined, next: CardGapsDocument) => CardGapsDocument
  /** Whether a gap may be removed: it is fixed. */
  removable: (gap: Pick<Gap, 'status'>) => boolean
  /** The document without its fixed gaps — all of them, or only those of `ids` — every id still given. */
  withoutFixed: (document: CardGapsDocument, ids?: readonly string[]) => CardGapsDocument
}

/** What ids are read from: a gaps document, or the parts of one. */
export interface GapIdSource extends Pick<CardGapsDocument, 'issued'> {
  gaps?: ReadonlyArray<Pick<Gap, 'id'>>
}
