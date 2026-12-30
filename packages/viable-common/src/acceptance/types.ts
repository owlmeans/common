import type { AreaKey } from '../areas/types.js'

// Kept as types: closed string unions, written as literals by every producer.
/** What a criterion is about: a business rule, an API contract, what a person sees, an integration. */
export type CriterionKind = 'rule' | 'api' | 'ui' | 'integration'

/** How a criterion is verified: a test level, an exploration of the running app, or a person. */
export type VerifyMethod = 'unit' | 'integration' | 'e2e' | 'exploration' | 'manual'

/**
 * Where a criterion stands — computed by `criterionStatusHelper.compute` from its evidence and the
 * card's gaps, never written by a step: `waived` alone is a person's decision, and it sticks.
 */
export type CriterionStatus = 'unverified' | 'passing' | 'failing' | 'blocked' | 'waived'

/** Who wrote a criterion: the analyst's draft, the design's `flow` step, a person, the restoration. */
export type CriterionOrigin = 'analyst' | 'design' | 'person' | 'restore'

/** What produced a piece of evidence. */
export type EvidenceKind = 'test' | 'exploration' | 'probe' | 'diagnostic' | 'finding' | 'judge' | 'person'

/**
 * What a piece of evidence says about the criterion it is appended to: it holds, it does not, or the check could not
 * be made (`blocked` — what stopped it is in the excerpt). A blocked one proves nothing and says nothing against the
 * criterion: it is not met by it, and never failing because of it.
 */
export type EvidenceVerdict = 'pass' | 'fail' | 'blocked'

/** A pointer to something that proves or disproves — a test, an exploration record, a finding. */
export interface EvidenceRef {
  kind: EvidenceKind
  /**
   * What it points at, in the producer's own address: a test case id (`tests/unit/x.test.ts > …`),
   * an exploration record, a report path, a finding id.
   */
  ref: string
  /** The run that produced it. */
  runId?: string
  /** A short excerpt worth showing beside it (bounded by the producer). */
  excerpt?: string
}

/** One verdict on one criterion, appended by a gate, the test runner or an explorer — never edited. */
export interface CriterionEvidence extends EvidenceRef {
  runId: string
  /** The verification method it came from. */
  method: VerifyMethod
  verdict: EvidenceVerdict
  /** When it was recorded (ISO 8601). The latest per method decides. */
  at: string
  /** A test that passed only on its retry. */
  flaky?: boolean
  /**
   * The test was written for this one criterion, because nobody can bring it about or see it in a browser (a prepared answer of
   * the model, a record of an earlier day): passed, it stands for the check in the running application that could not be made.
   */
  proof?: true
}

/**
 * One testable statement a card must make true.
 *
 * Ids: `C<n>` on a story card (its one flow `F1`); in a monolithic spec `F<n>.C<m>` inside flow
 * `F<n>`, `X.C<m>` for a cross-flow rule (flow `X`) and `<app>.C<m>` for an app's own (flow `<app>`).
 */
export interface AcceptanceCriterion {
  id: string
  /** One testable sentence, in the person's language. */
  statement: string
  kind: CriterionKind
  /** The stated requirement ids it verifies; `[]` only for a navigation criterion of the analyst's. */
  requirements: string[]
  /**
   * How it is verified: `passing` needs the latest evidence of every method listed to pass — or the latest
   * `exploration`, whose check in the running app proves a criterion of any method.
   */
  verify: VerifyMethod[]
  status: CriterionStatus
  /** Appended by gates, the test runner and explorers only; a person never edits it. */
  evidence?: CriterionEvidence[]
  origin?: CriterionOrigin
  /** What the writer assumed where the requirement left a choice open, in the person's language. */
  assumption?: string
  /**
   * The statement the person confirmed, kept word for word the first time the design re-states it, never replaced by a
   * later change and dropped when the wording returns to it. Absent: never changed.
   */
  confirmed?: string
  /**
   * Induced from this person's gap (`G3`), which named no criterion: temporary — dropped with its gap, never counted in
   * the card's tally (`workVerificationHelper.tallyOf`), counted by its outcome. A person may clear it ("Keep as a
   * criterion"), never set it.
   */
  gap?: string
}

/**
 * One flow of a card: a story card's single flow `F1`, a monolithic spec's `F<n>`, its cross-flow
 * rules `X`, or an app's own criteria under the app's name.
 */
export interface AcceptanceFlow {
  id: string
  title: string
  /** The flow told as a story — who does what and what the system answers. */
  narrative: string
  /** The area acting in it, by key. */
  area?: AreaKey
  /** The app serving it, by name — in a project split into apps. */
  app?: string
  /**
   * The main-flow step (1-based) that names it (monolithic spec: "Step 2 → F2, F3"). It breaks ties
   * in the build order; a flow off the main flow has none and comes after the ones that do.
   */
  step?: number
  /** The flows it builds on (monolithic spec), by id. */
  dependsOn?: string[]
  /** The entities whose first record it creates, by name. */
  creates?: string[]
  /** The entities it reads, by name. */
  reads?: string[]
  /** The stated requirement ids placed on it. */
  requirements: string[]
  criteria: AcceptanceCriterion[]
}

/** The `acceptance` document of a card: its flows and their criteria. */
export interface AcceptanceDocument {
  version: number
  flows: AcceptanceFlow[]
  /**
   * The digest of the specification text the flows were derived from (a monolithic spec). A text
   * whose digest differs means a person edited it since: the flows are stale until Realign re-derives
   * them, keeping their ids.
   */
  specificationHash?: string
  /**
   * The highest ids ever given in this document, so a removed id is never handed out again
   * (`acceptanceIdHelper`). Absent on a document written before it: the ids it names stand in.
   */
  issued?: AcceptanceIssued
}

/**
 * The high-water marks of an acceptance document's ids: the highest number ever given per kind of id,
 * kept after the flow or criterion that carried it is removed.
 */
export interface AcceptanceIssued {
  /** The highest `F<n>`. */
  flows?: number
  /** The highest `C<n>` of a story card's criteria (no flow prefix). */
  criteria?: number
  /** Per flow id, the highest `<flow>.C<n>` of a monolithic spec's criteria. */
  flowCriteria?: Record<string, number>
}
