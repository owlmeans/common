import type { AreaKey } from '../../areas/types.js'
import type { AcceptanceDocument } from '../types.js'

// Kept as a type: a closed string union, written as literals by the helper.
/**
 * Why an acceptance document has no build order: its flows depend on each other in a circle of explicit
 * `dependsOn` (`cycle`; creator-before-reader never makes one), or a flow builds on one the document does
 * not hold (`dangling`).
 */
export type AcceptanceSliceIssueKind = 'cycle' | 'dangling'

/** One reason the flows cannot be ordered — a validation error the approval (G1) refuses. */
export interface AcceptanceSliceIssue {
  kind: AcceptanceSliceIssueKind
  /**
   * `cycle`: every flow caught in one circle (one strongly connected group), in build-order key order;
   * `dangling`: the one flow whose `dependsOn` names the missing id.
   */
  flows: string[]
  /** `dangling`: the id the flow builds on that no slice flow of the document has. */
  missing?: string
}

/** One flow of the build order: what one slice of a build implements and proves. */
export interface AcceptanceSlice {
  /** The flow's id (`F<n>`; `F1` on a story card). */
  flow: string
  /** Its place in the build order, 1-based. */
  order: number
  title: string
  area?: AreaKey
  /** The app serving it — whose `sub-spec` the slice's web episode pins. */
  app?: string
  /** The main-flow step that names it. */
  step?: number
  /**
   * The flows that must be built first: its own `dependsOn`, then the creators of the entities it
   * reads (it creates none of them itself) wherever that closes no circle, each once, in build order.
   */
  after: string[]
  /** The entities whose first record it creates. */
  creates: string[]
  /** The entities it reads. */
  reads: string[]
  /** The stated requirement ids placed on it: the flow's own plus those its criteria verify. */
  requirements: string[]
  /** Its own criteria's ids (`F<n>.C<m>`, or `C<n>` on a story card). */
  criteria: string[]
  /** The cross-flow rules (`X.C<m>`) that verify a requirement placed on it. */
  rules: string[]
}

/** A document's build order. */
export interface AcceptanceSlicePlan {
  slices: AcceptanceSlice[]
  /**
   * The criteria no slice carries — an app's own (`<app>.C<m>`) and the cross-flow rules that verify
   * no requirement placed on a flow — for the run gate to prove.
   */
  unsliced: string[]
}

/**
 * One acceptance document read as a build order — `makeAcceptanceModel(doc)`, built where it is needed and
 * never stored. Pure: every member reads the document it was built over, and none changes it.
 */
export interface AcceptanceModel {
  /** The document the model reads. */
  readonly doc: AcceptanceDocument
  /**
   * The flows in build order: topological on `dependsOn` (hard) plus creator-before-reader per
   * entity (soft: `creates` / `reads`, names compared trimmed and case-blind; a flow that creates an
   * entity waits for no other creator of it; an inferred edge that would close a circle is dropped —
   * those agreeing with the build-order key are kept first, so of two flows that create and read each
   * other's entities the earlier one is built first); ties go to the earlier main-flow `step` (a flow
   * without one last), then the lower flow number, then the id. Only `F<n>` flows are slices — the cross-flow `X`
   * and an app's own criteria are carried as `rules` or left `unsliced`.
   *
   * Throws `AcceptanceSlicesInvalid` (its `issues` the same as {@link sliceIssues}) when the flows cannot
   * be ordered.
   */
  slicePlan: () => AcceptanceSlicePlan
  /**
   * Why the document has no build order — every circle of explicit `dependsOn` and every dangling `dependsOn` — or `[]`. Never
   * throws: the approval (G1) lists these as open.
   */
  sliceIssues: () => AcceptanceSliceIssue[]
}
