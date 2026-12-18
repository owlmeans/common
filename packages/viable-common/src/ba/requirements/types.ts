import type { RequirementPart } from '../consts.js'
import type {
  MergedUserStoryDraft, RequestedUserStoryDraft, RequirementsDocument, StatedRequirement,
} from '../types.js'

/** One story's own requirements, as `docs/requirements.md` lists them. */
export interface RequirementsFileUserStory {
  code: string
  title: string
  items: StatedRequirement[]
}

/** How `requirementsHelper.mergeRequested` bounds what it inserts. */
export interface MergeRequestedOptions {
  /**
   * The most requested stories kept, in input order (repeats and blanks do not count). Default
   * `REQUESTED_USER_STORY_CAP`; `Number.POSITIVE_INFINITY` keeps every one.
   */
  cap?: number
}

/** How `requirementsHelper.card` renders when given options instead of a part list. */
export interface RequirementsCardOptions {
  /**
   * The parts the reading step delivers: tagged on each requirement's lines. Every requirement and every
   * one of its parts is listed regardless — a part is emphasis, never a filter. Absent or empty, nothing
   * is tagged.
   */
  emphasis?: readonly RequirementPart[]
}

/** Ids already given out by earlier runs that a reconciliation must never hand to another item. */
export interface ReconcileIdsOptions {
  /** Ids an earlier reconciliation withdrew (the document's `withdrawn` decisions) — reserved, never reused. */
  reserved?: readonly string[]
}

/** The incoming items of a re-run under the ids the earlier run gave them. */
export interface RequirementsReconciliation {
  /** Every incoming item: matched ones under their previous id, new ones under the next free id; sorted by id. */
  items: StatedRequirement[]
  /**
   * The previous ids no incoming item matched, sorted by id: reserved from now on — the caller records each as a
   * `withdrawn` decision so a later run never reuses it.
   */
  withdrawn: string[]
}

/**
 * The stated requirements of a project and its stories: ordering, slicing and every rendering of
 * them a person or a model reads.
 *
 * Pure and deterministic — no clock, no path, no locale — so equal input renders byte-identical
 * output, and a rendering that sits in a cached prompt prefix stays cached.
 */
export interface RequirementsHelper {
  /** `R` ids before `S` ids before `M` ids, then numerically: `R2` before `R10`. */
  compareIds: (a: string, b: string) => number
  /** The items that carry a non-empty text for any of `parts`, sorted by id. */
  partsOf: (items: readonly StatedRequirement[], parts: readonly RequirementPart[]) => StatedRequirement[]
  /**
   * The markdown card a stage's model reads.
   *
   * With a part list (the original form): one `##` per requested part (in the order of `parts`), one
   * line per requirement with its quote, packages under the technical part only; `''` when no item
   * carries any of `parts`.
   *
   * With `{ emphasis }`: EVERY requirement, sorted by id, with its statement, quote, every part it
   * carries (the emphasised ones tagged `(this step)`), its packages and its platform note; `''` only
   * for no items.
   *
   * Every `@owlmeans/` scope is stripped from the rendered text, so a package-detection prompt plugin
   * never derives a block from a card.
   */
  card: (items: readonly StatedRequirement[], parts: readonly RequirementPart[] | RequirementsCardOptions) => string
  /**
   * The ids of a re-run's requirements reconciled with the previous run's, so an id names the same ask on
   * every run (a structure-step advice round re-extracts with the person's ideas).
   *
   * An incoming item whose quote or one of its `alsoQuoted` (case and whitespace collapsed) matches a
   * previous item's quote or `alsoQuoted` — same id prefix, each previous item matched once — keeps that
   * item's id. An item no exact quote matched then falls back to span containment: one quote inside the
   * other as whole words, edge punctuation ignored (an advice round quoting a little more or a little less
   * of the same sentence), same prefix, a previous item no other item kept, the shorter quote at least
   * `REQUIREMENT_RECONCILE_MIN_SHARE` of the longer — decided over every such pair at once, the largest share
   * first (then the earlier incoming, then the earlier previous item). Every other incoming item gets the next number of its
   * prefix past every previous, reserved and kept id, in input (text) order. Previous ids nothing matched
   * are answered as `withdrawn`. Pure.
   */
  reconcileIds: (
    previous: readonly StatedRequirement[], incoming: readonly StatedRequirement[], options?: ReconcileIdsOptions,
  ) => RequirementsReconciliation
  /**
   * Sections 5–9 of the project specification — requested capabilities, business rules,
   * technical, UX and UI, provided by the platform — each line marked `**R<n>**`.
   *
   * Starts with a blank-line separator so it can be appended to a specification text; a section
   * with no line is omitted; `''` when no section has one.
   */
  specificationSections: (items: readonly StatedRequirement[]) => string
  /** The ids marked `**R<n>**` / `**S<n>**` / `**M<n>**` in a specification text. */
  idsInSpecification: (spec: string) => Set<string>
  /**
   * The items whose marker is still in a (person-edited, confirmed) specification, sorted by id.
   *
   * None of the markers left means the person removed the sections: the answer is `[]`.
   */
  retained: (items: readonly StatedRequirement[], spec: string) => StatedRequirement[]
  /** A story's slice of the project document: the items assigned to `code`, without `stories`. */
  sliceFor: (doc: RequirementsDocument, code: string) => StatedRequirement[]
  /** The ids per part a target story file's frontmatter carries; a part with none is omitted. */
  frontmatterOf: (items: readonly StatedRequirement[]) => Partial<Record<RequirementPart, string[]>>
  /** The markdown body of the target's `docs/requirements.md`. */
  requirementsFile: (project: RequirementsDocument, userStories: readonly RequirementsFileUserStory[]) => string
  /** A stable hash of the items — the `requirementsHash` a design's provenance records. */
  digest: (items: readonly StatedRequirement[]) => string
  /**
   * Insert the requested stories into the merged flow.
   *
   * Each lands right after the LAST entry that belongs to flow story `after` (the flow entry and
   * the entries that follow it before the next flow entry), as a `requested` entry carrying the
   * clamped anchor; a draft with no anchor goes to the end and carries none. A draft that repeats
   * an existing entry's text (case and whitespace collapsed) is dropped. The flow and connective entries are never
   * moved relative to each other, so every connective `after` stays valid. Every entry keeps its
   * draft's `area` key. At most `options.cap` requested stories are kept (default
   * `REQUESTED_USER_STORY_CAP`), in input order; a caller that files every requested story passes
   * `{ cap: Number.POSITIVE_INFINITY }`.
   */
  mergeRequested: (
    merged: readonly MergedUserStoryDraft[], requested: readonly RequestedUserStoryDraft[], options?: MergeRequestedOptions,
  ) => MergedUserStoryDraft[]
  /**
   * One card's requirements from two writers — what it already holds (`kept`, never changed) and what
   * arrives (`incoming`: requirements moved in from another card, or the card's own quoted afresh):
   * an incoming item whose quote and source an item already carries is dropped (case and whitespace
   * collapsed); one whose id is taken is kept under the next free id of its own prefix when it is the
   * card's own (`S` a story's, `M` its files'), and dropped when it is a prompt's (`R` ids are the
   * project's, one item each). Sorted by id.
   */
  mergeItems: (kept: readonly StatedRequirement[], incoming: readonly StatedRequirement[]) => StatedRequirement[]
}
