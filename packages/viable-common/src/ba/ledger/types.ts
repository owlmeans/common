import type { AcceptanceDocument, CriterionStatus } from '../../acceptance/types.js'
import type { FlowContract } from '../../design/flow/types.js'
import type { Gap } from '../../gaps/types.js'
import type { TestReportDocument } from '../../reports/types.js'
import type { RequirementKind } from '../consts.js'
import type { RequirementsDocument } from '../types.js'

// Kept as types: closed string unions, written as literals by every producer.
/**
 * What was decided about a requirement that will not be built as stated: it is not planned (out of
 * this project's scope), withdrawn by the requester, or waived (accepted unmet).
 */
export type RequirementDecisionKind = 'not-planned' | 'withdrawn' | 'waived'

/** Who decided: the person, or the analyst proposing it (a proposal a gate never counts). */
export type RequirementDecisionAuthor = 'person' | 'analyst'

/** Where a requirement is placed: a story, a monolithic flow, a cross-flow rule, an app's sub-spec, the platform. */
export type LedgerPlacementKind = 'story' | 'flow' | 'rule' | 'sub-spec' | 'platform'

/**
 * How far a requirement got, furthest first among the ones that apply: decided (`withdrawn`,
 * `not-planned`, `waived`), `gap` (an open gap names it — on one of its criteria, or on the requirement
 * alone, which blocks no criterion — so it never reads verified while the gap is open), `verified` (every
 * criterion passing or waived), `designed` (every criterion cited by the design), `specified` (a criterion
 * names it), `placed` (a card or flow carries it), `open` (nothing yet).
 */
export type LedgerRowStatus =
  | 'open' | 'placed' | 'specified' | 'designed' | 'verified' | 'gap' | 'not-planned' | 'withdrawn' | 'waived'

/** The gates the ledger answers: approval (G1), design (G2), completion (G3). */
export type LedgerGateName = 'G1' | 'G2' | 'G3'

/**
 * What a gate found open: a requirement on no card and with no decision (`unplaced`), a placed
 * requirement no criterion names (`no-criterion`), a criterion the design does not cite
 * (`no-design`), a criterion neither met nor covered by an open gap (`unmet`).
 */
export type LedgerGateProblem = 'unplaced' | 'no-criterion' | 'no-design' | 'unmet'

/**
 * Advice a gate gives beside its verdict — never a refusal: `split-project` when the approval (G1) counts
 * at least `REQUIREMENTS_REVIEW_THRESHOLD` open `story` and `rule` requirements.
 */
export type LedgerGateAdvice = 'split-project'

/** One decision about one requirement (`RequirementsDocument.decisions`). */
export interface RequirementDecision {
  /** The requirement's id. */
  id: string
  kind: RequirementDecisionKind
  /** Why, in the person's language — never empty. */
  reason: string
  by: RequirementDecisionAuthor
  /** When it was decided (ISO 8601). */
  at: string
}

/** One place a requirement is carried. */
export interface LedgerPlacement {
  kind: LedgerPlacementKind
  /**
   * The story's code, the flow's id (`F<n>`), the cross-flow `X`, the app's name — or the
   * requirement's own id on the platform.
   */
  ref: string
  /** The card that carries it — the story's code again, or the monolithic spec's. Absent on the platform. */
  card?: string
}

/** One criterion as the ledger reads it, across cards. */
export interface LedgerCriterion {
  /** `<card>/<criterion>` — the card's code and the criterion's card-local id, as a test tag cites it. */
  ref: string
  card: string
  id: string
  /** The requirement ids it verifies. */
  requirements: string[]
  /** Whether the card's design cites it. */
  design: boolean
  /** The test case ids that carry its tag in the last report. */
  tests: string[]
  /** The ids of the card's OPEN gaps that name it. */
  gaps: string[]
  status: CriterionStatus
}

/** One stated requirement, end to end. */
export interface LedgerRow {
  requirement: string
  /**
   * The card a card's own requirement belongs to — an `S` or `M` id quoted on that card only, numbered
   * per card. Absent on the project's requirements.
   */
  card?: string
  kind: RequirementKind
  placements: LedgerPlacement[]
  decision?: RequirementDecision
  /** The criteria that verify it, as `<card>/<criterion>` refs. */
  criteria: string[]
  /** Whether every one of its criteria is cited by its card's design (false with none). */
  design: boolean
  /** The test case ids that verify it, through its criteria. */
  tests: string[]
  /** The open gaps naming it or one of its criteria, as `<card>/<gap>` refs. */
  gaps: string[]
  status: LedgerRowStatus
}

/**
 * Every stated requirement, end to end: where it is placed, which criteria verify it, whether the
 * design cites them, which tests prove them and what is still open. Derived, never edited — the
 * `ledger` document holds a snapshot a gate wrote, for display.
 */
export interface RequirementLedger {
  version: number
  rows: LedgerRow[]
  criteria: LedgerCriterion[]
}

/** One card's documents as the ledger reads them. */
export interface LedgerCardSource {
  /** The card's code — what a criterion ref and a requirement's `stories` name. */
  card: string
  /** A monolithic spec: its flows' ids (`F<n>`), `X` and app names place requirements as flows, rules and sub-specs. */
  monolith?: boolean
  /** The card's own requirements slice. */
  requirements?: RequirementsDocument
  acceptance?: AcceptanceDocument
  /** The design's flow contract — its steps' `criteria` are the design refs. */
  flow?: FlowContract
  /** Further criterion ids the design cites outside its flow contract. */
  designRefs?: string[]
  report?: TestReportDocument
  gaps?: Gap[]
}

/** Extra placements a caller knows of (a requirement assigned to an app's sub-spec, a container's flow). */
export interface LedgerPlacementInput extends LedgerPlacement {
  requirement: string
  /** For a card's own requirement: its card. */
  owner?: string
}

/** What a ledger is derived from. */
export interface LedgerSource {
  /** The project's requirements document — every stated requirement and its decisions. */
  requirements: RequirementsDocument
  cards: LedgerCardSource[]
  placements?: LedgerPlacementInput[]
}

/** One thing a gate found open. */
export interface LedgerGateIssue {
  problem: LedgerGateProblem
  requirement?: string
  /** The `<card>/<criterion>` ref. */
  criterion?: string
  card?: string
}

/** A gate's answer: `ok` when nothing is open. */
export interface LedgerGate {
  gate: LedgerGateName
  ok: boolean
  open: LedgerGateIssue[]
  /** Advice beside the verdict; absent when there is none. It never changes `ok`. */
  advice?: LedgerGateAdvice[]
}

/** The counts a person sees: "17 stated · 12 delivered · 3 in progress · 1 gap · 1 not planned". */
export interface LedgerSummary {
  stated: number
  delivered: number
  inProgress: number
  open: number
  gaps: number
  notPlanned: number
  waived: number
  withdrawn: number
  /** Platform-provided or unsupported requirements — handled by the platform, never built. */
  platform: number
}

/**
 * The requirement ledger: derived from the requirements, the cards' acceptance, designs, test reports
 * and gaps, and the three gates read from it. Pure.
 */
export interface LedgerHelper {
  /**
   * The ledger of `source`: one row per stated requirement, one criterion per acceptance criterion of
   * every card. A criterion's status is recomputed by `criterionStatusHelper.compute` from its
   * evidence and the card's gaps; a requirement of kind `platform` or `unsupported` is placed on the
   * platform by itself.
   */
  derive: (source: LedgerSource) => RequirementLedger
  /**
   * G1, before a person approves the plan: every `story` and `rule` requirement is placed, or carries
   * a person's `not-planned` or `waived` decision with a reason, or is withdrawn. With at least
   * `REQUIREMENTS_REVIEW_THRESHOLD` such requirements not decided away, it advises `split-project`.
   */
  approval: (ledger: RequirementLedger) => LedgerGate
  /**
   * G2, before a card is built: every criterion of `card` is cited by its design, and every
   * requirement placed on it is named by a criterion. Every card when `card` is absent.
   */
  design: (ledger: RequirementLedger, card?: string) => LedgerGate
  /**
   * G3, before a card is completed: every criterion of `card` is passing or waived, or covered by an
   * open gap. Every card when `card` is absent.
   */
  completion: (ledger: RequirementLedger, card?: string) => LedgerGate
  /** The counts a person sees. */
  summary: (ledger: RequirementLedger) => LedgerSummary
  /**
   * The decisions of several lists as one: one per requirement id, the last recorded winning except
   * that a person's decision is never replaced by an analyst's proposal; copies, ordered by id
   * (`requirementsHelper.compareIds`). The rule `derive` reads every decision list with.
   */
  mergeDecisions: (...lists: Array<readonly RequirementDecision[] | undefined>) => RequirementDecision[]
}
