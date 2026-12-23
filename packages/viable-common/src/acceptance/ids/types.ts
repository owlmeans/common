import type { AcceptanceDocument, AcceptanceIssued } from '../types.js'

/**
 * The one rule for an acceptance document's new ids, shared by every writer (the web's editor, the engine's
 * patches): an id once given is never given again, even after its flow or criterion is removed.
 *
 * A document carries its high-water marks in `issued`; one written before them falls back to the highest id it
 * names. Ids are read wherever the document names them — flow ids, criterion ids, `dependsOn`, any string that is
 * an id or ends `/<id>` (a criterion ref) — and from `taken` (ids a test, a gap or a stored ref still names). An induced
 * criterion's id (`G3`, `F2.G3` — its gap's own) is never minted here and raises no mark.
 */
export interface AcceptanceIdHelper {
  /** The marks of a document: its `issued`, raised to every id it names and every `taken` one. Pure. */
  issuedOf: (document: AcceptanceDocument | null | undefined, taken?: readonly string[]) => AcceptanceIssued
  /**
   * The id the next criterion gets: `C<n>` without `flow` (a story card), `<flow>.C<n>` inside a monolithic
   * spec's flow — past every mark of its kind. Pure: nothing is recorded (see `mintCriterionId`).
   */
  nextCriterionId: (document: AcceptanceDocument | null | undefined, flow?: string, taken?: readonly string[]) => string
  /** The id the next flow gets, `F<n>`, past every flow mark. Pure: nothing is recorded (see `mintFlowId`). */
  nextFlowId: (document: AcceptanceDocument | null | undefined, taken?: readonly string[]) => string
  /** `nextCriterionId`, and the document with that id recorded in its marks — add the criterion to it. */
  mintCriterionId: (document: AcceptanceDocument, flow?: string, taken?: readonly string[]) => AcceptanceIdMint
  /** `nextFlowId`, and the document with that id recorded in its marks — add the flow to it. */
  mintFlowId: (document: AcceptanceDocument, taken?: readonly string[]) => AcceptanceIdMint
  /**
   * The next version of a document with every mark of the previous one kept: call it on every write, so an id
   * the edit removed stays given. `next` is returned with `issued` raised; nothing else changes.
   */
  carry: (previous: AcceptanceDocument | null | undefined, next: AcceptanceDocument) => AcceptanceDocument
}

/** A new id and the document that records it. */
export interface AcceptanceIdMint {
  id: string
  document: AcceptanceDocument
}
