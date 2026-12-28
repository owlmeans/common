import type { Workcard } from '@owlmeans/planning'
import type { AnyViableWorkCard, ViableWorkFields } from '../types.js'

/** Reading work cards of every kind — what a rule, a board or a run asks before it branches on the type. */
export interface ViableWorkHelper {
  /** One of the five work types (`VIABLE_WORK_TYPES`). */
  isWorkType: (type?: string | null) => boolean
  /** A work card — kind `card` AND a work type. */
  isWorkCard: (card?: Workcard | null) => card is AnyViableWorkCard
  /** A spec card or a feature — a type that holds members. */
  isContainerType: (type?: string | null) => boolean
  /** A container work card. */
  isContainer: (card?: Workcard | null) => card is AnyViableWorkCard
  /**
   * The container a member sits in: its second `parents` entry (the project stays the primary
   * parent). `undefined` for a card in no container.
   */
  containerIdOf: (card: Pick<Workcard, 'parent' | 'parents'>) => string | undefined
  /**
   * `fields` fitted to a work type: only the keys the type declares, and the required ones the type
   * needs filled — a user story's `area` (`guest` when none) and `primary` (`false`). What a create
   * whose type changed, or a retype, writes.
   */
  fieldsFor: (type: string, fields?: Record<string, unknown> | null) => ViableWorkFields
  /**
   * The paths a retype to `type` must clear: every `fields.<key>` the card holds that the type does
   * not declare.
   */
  unsetFor: (type: string, fields?: Record<string, unknown> | null) => string[]

  // ── The work flow's statuses (`ViableWorkcardStatus`); a status another flow declares answers `false`. ──

  /**
   * A run works on the card: `in-design` (its design run), `in-progress` (its development), `fixing-gaps` (a Fix gaps
   * run) or `in-testing` (a test run).
   */
  isRunning: (status?: string | null) => boolean
  /** The design stage: `in-design`, `design-failed` or `designed`. */
  isDesignStage: (status?: string | null) => boolean
  /** The browser-test stage: `developed` (built, its tests waiting) or `in-testing` (a test run working). */
  isTestStage: (status?: string | null) => boolean
  /** A failed run of either stage: `failed` (development), `design-failed` (design) — and `gaps` (open gaps). */
  isFailed: (status?: string | null) => boolean
  /**
   * Whether a start of the card must design it first: `planned` and `design-failed` always; `failed` only
   * when the card holds no current design (`hasDesign`). A designed card never does.
   */
  needsDesign: (status: string | null | undefined, hasDesign: boolean) => boolean
  /** A person may delete the card: `planned`, `design-failed`, `designed`, `failed`, `gaps`. */
  isDeletable: (status?: string | null) => boolean
  /** A person may change the card's type: `planned`, `design-failed`, `failed` — never a designed, developed or gaps one. */
  isRetypable: (status?: string | null) => boolean
  /** A person may select the card for Run together or Group: `planned`, `design-failed`, `designed`, `failed`, `gaps`. */
  isSelectable: (status?: string | null) => boolean
  /** A person may change the card's text: `planned`, `design-failed`, `designed`, `failed`, `gaps`. */
  isTextEditable: (status?: string | null) => boolean
}
