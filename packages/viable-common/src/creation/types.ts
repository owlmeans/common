import type { AcceptanceCriterion, AcceptanceDocument } from '../acceptance/types.js'
import type { WorkcardDraft } from '../areas/types.js'
import type { UserStoryKind } from '../ba/consts.js'
import type { RequirementDecision } from '../ba/ledger/types.js'
import type { SpecGrouping } from '../work/types.js'
import type { CreationMode } from './consts.js'

// Kept as a type: a closed string union.
/**
 * Where a draft came from: a main-flow step, a connective story, one the requester asked for — or one
 * the analysis suggests, which the person approves or drops before confirm.
 */
export type CreationDraftKind = `${UserStoryKind}` | 'suggested'

/** One story the analysis drafted before confirm. */
export interface CreationDraft extends WorkcardDraft {
  /** `D<n>`, unique in the plan — what the grouping names until confirm files the card. */
  ref: string
  kind: CreationDraftKind
  /** Its place in the build order, 1-based. */
  order: number
  /** The flow draft it follows (its `ref`), for a connective or an anchored requested one. */
  after?: string
  /** The stated requirement ids it carries. */
  requirements: string[]
  /** Its acceptance criteria (`C<n>`), filed as the card's `acceptance` flow `F1` on confirm. */
  criteria: AcceptanceCriterion[]
  /** The primary story — the landing candidate. */
  primary?: boolean
}

/** One app's part of a monolithic spec. */
export interface CreationSubSpec {
  /** The app's name. */
  app: string
  /** Its sub-spec, in Markdown. */
  body: string
}

/**
 * What the analysis drafted before confirm, for the person to review and approve: the drafts (story
 * mode) or the monolithic spec's flows (monolith mode), how they group into specs, and the decisions
 * about requirements that will not be built as stated.
 */
export interface CreationPlan {
  version: number
  mode: CreationMode
  /** The story drafts, in build order. Empty in monolith mode. */
  drafts: CreationDraft[]
  /** How the drafts group into specs, by draft `ref`. */
  grouping: SpecGrouping
  decisions: RequirementDecision[]
  /** Monolith mode: the spec's flows and criteria. */
  acceptance?: AcceptanceDocument
  /** Monolith mode, a project split into apps: one sub-spec per app. */
  subSpecs?: CreationSubSpec[]
}
