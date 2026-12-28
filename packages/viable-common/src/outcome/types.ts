import type { CriterionStatus, EvidenceRef } from '../acceptance/types.js'
import type { Gap } from '../gaps/types.js'

// Kept as types: closed string unions, written as literals by every producer.
/** The verdict of a run's gate: the full build, every app's boot, the whole test suite, the audits. */
export type RunGateVerdict = 'pass' | 'fail'

/**
 * How a card came out of a build: every criterion passing or waived (`passed`), built with named gaps
 * (`gaps`), not built through (`failed`), or not started because something it depends on was not
 * built (`not-built`).
 */
export type CardOutcomeStatus = 'passed' | 'gaps' | 'failed' | 'not-built'

/** What could not be reached: a material reference, a capability grant, a probe of an adapter. */
export type UnavailabilityRefKind = 'material-reference' | 'grant' | 'probe'

/** Why it could not be reached. A generated error string never certifies an outage — a probe decides. */
export type UnavailabilityReason =
  | 'private' | 'not-found' | 'refused' | 'timeout' | 'rate-limited' | 'unreachable' | 'confirmed-absent'
  | 'local-adapter-broken'

/** When a retry makes sense: new credentials, a new source, a grant, after a time, or a changed artifact. */
export type UnavailabilityRetryKind = 'credentials' | 'source' | 'grant' | 'after' | 'artifact-changed'

/** What an unavailability record is about. */
export interface UnavailabilityRef {
  kind: UnavailabilityRefKind
  /** The reference's own id — a material path or link, a grant key, a probe name. */
  id: string
}

/** The condition under which a retry makes sense. */
export interface UnavailabilityRetry {
  kind: UnavailabilityRetryKind
  /** For `after`: the earliest moment (ISO 8601). */
  at?: string
}

/**
 * Something a run could not do, for which requirements, why, and when trying again makes sense.
 * Stored durably and reused on a replay, so the same outage is decided once.
 */
export interface Unavailability {
  id: string
  ref: UnavailabilityRef
  /** The stated requirement ids it leaves unmet. */
  requirements: string[]
  /** The member cards it concerns, by code. */
  members: string[]
  /** The version of the evidence it was decided on — a changed reference outcome decides again. */
  evidenceVersion: string
  reason: UnavailabilityReason
  retryWhen: UnavailabilityRetry
  /** When it was decided (ISO 8601). */
  decidedAt: string
}

/** What a build left in the tree. */
export interface BuiltInventory {
  /** Project-relative paths written. */
  files: string[]
  /** Registry identities built (`screen:orders-list`, `api:orders`). */
  pieces: string[]
}

/** What a build spent. */
export interface UsageSummary {
  /** Model calls. */
  calls: number
  inputTokens: number
  outputTokens: number
  /** Of the input, the tokens served from a provider cache. */
  cachedTokens: number
  /** Wall-clock milliseconds. */
  ms: number
  /** The priced cost, when the caller prices it. */
  costUsd?: number
}

/** One criterion of a card as the build left it. */
export interface CardOutcomeCriterion {
  id: string
  status: CriterionStatus
  /** What proves it — the evidence this build appended (a `CriterionEvidence` is one). */
  evidence: EvidenceRef[]
}

/**
 * What one card came out of a build as — what replaces warning text and undelivered labels. The
 * platform's run terminal maps it to a transition.
 */
export interface CardOutcome {
  cardId: string
  code: string
  /** The acceptance flow it was built as, for a slice of a monolithic spec. */
  flow?: string
  status: CardOutcomeStatus
  /** Why it is `failed` or `not-built` — e.g. the dependency that was not built. */
  reason?: string
  criteria: CardOutcomeCriterion[]
  gaps: Gap[]
  unavailable: Unavailability[]
  built: BuiltInventory
  /** Project-relative paths the build removed. */
  removed: string[]
  /**
   * The keys of the plan items that were not finished. A card with one is not done, whatever its criteria say.
   * Absent — a build from before it was recorded, or nothing was left.
   */
  unbuilt?: string[]
  usage: UsageSummary
}

/** The run's own verdict and where its full report is. */
export interface RunOutcomeRun {
  gate: RunGateVerdict
  /** Where the run's report is stored (the `run-report` document, or a file). */
  reportRef: string
  /**
   * The run gate ended with a build or boot failure open: the tree it leaves does not build or start. `false` —
   * every app built and booted, so a failed gate failed on findings or tests alone and the tree is worth keeping.
   * Absent — a build from before it was recorded: whether the tree boots is unknown.
   */
  broken?: boolean
}

/** What every build returns: the run's verdict and one outcome per card it built or meant to build. */
export interface RunOutcome {
  version: number
  run: RunOutcomeRun
  cards: CardOutcome[]
}
