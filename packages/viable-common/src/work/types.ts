import type { AreaKey } from '../areas/types.js'
import type { RunSliceStatus } from '../reports/types.js'
import type {
  TaskOperationKind, TaskOperationStatus, TriageKind, WorkBatchKind, WorkDesignOutcome, WorkOutcome, WorkPlanStage, WorkProposalKind,
  WorkProposalStatus,
} from './consts.js'

/** One member of a run, in the order the plan builds it. */
export interface WorkPlanMember {
  /** The member card's id. */
  card: string
  /** The member card's code — what a target file names. */
  code?: string
}

/**
 * A new member a planned run files before it builds it — what a standalone feature's scope draws
 * (`BAHelper.scopeFeature`). `card` and `code` are filled once the member is filed, so a resumed run
 * never files it twice.
 */
export interface WorkPlanDraft {
  /** Stable within the plan: `d-1`, `d-2`, … */
  ref: string
  /** The member's narrative, in the product's language. */
  narrative: string
  /** The member's area (the role it serves), by key. */
  area?: AreaKey
  /** The work type it is filed as — a user story when absent. */
  type?: string
  /** The card filed for it. */
  card?: string
  /** That card's code. */
  code?: string
}

/**
 * One piece a planned run changes: which card's work it belongs to, which part, and what changes.
 * Code fills `unit` with a card code; `part` is a piece identity of the registry or a piece kind.
 */
export interface WorkPlanTarget {
  /** The code of the card (the unit) the change serves. */
  unit: string
  /** The piece — a registry identity (`screen:orders-list`) or a piece kind (`api`). */
  part: string
  /** The file the piece lives in, when known. */
  path?: string
  /** What changes, in the product's language. */
  change: string
}

/** How one member or target of a run ended. */
export interface WorkPlanOutcome {
  /** The member card's id or a target's unit code. */
  card: string
  outcome: WorkOutcome
  /** Why, when it did not complete. */
  reason?: string
}

/**
 * One batch of a container's implementation plan: the cards built together in ONE combined pass, the
 * improvements built in one planned run, or tasks — the implementation planner's answer, settled by code.
 * A run executes its batches one after another; a budget stop lands only between two of them.
 */
export interface WorkPlanBatch {
  kind: WorkBatchKind
  /**
   * Its cards, in build order. The container's own unit — its own requirements, built like a member — is
   * the container itself: `{ card: <container id>, code: <container code> }`.
   */
  members: WorkPlanMember[]
  /** Set when the batch holds the container's own unit. */
  own?: boolean
  /** Why the batch stands where it does — one sentence. */
  reason?: string
  /**
   * The units the batch's design left standing, by code, in build order — what its development builds. Written
   * by the design run (`vib:work:design`); absent on a plan its design never reached.
   */
  units?: string[]
}

/**
 * One slice of a card's plan: the part of it built in one go — a member of a container, a flow of a card that is
 * a whole application, or the card itself.
 */
export interface WorkPlanSlice {
  /** The build's own key: `story:<code>` for a member or a story, `flow:<id>` for a flow or an app's own rules. */
  key: string
  /** The card it builds. */
  card: string
  code: string
  title: string
  /** The acceptance flow it builds. */
  flow?: string
  /** The app it is built in; absent is main. */
  app?: string
  area?: string
  /** The slices it is built after because it needs them, by key. */
  deps: string[]
  /** The criteria it proves, by the card's own ids. */
  criteria: string[]
  /** Why it stands at this place of the order — in the product's language. */
  reason?: string
  /** How its build ended; absent — not built yet. */
  outcome?: RunSliceStatus
  outcomeReason?: string
}

/** One time the plan was changed after it was first written, and why. */
export interface WorkPlanRework {
  /** ISO timestamp. */
  at: string
  stage: WorkPlanStage
  reason: string
}

/** How the design of one member of a planned run ended (`WorkPlan.designs`). */
export interface WorkPlanDesignOutcome {
  /** The member card's id (the run card's own for a container's own unit). */
  card: string
  /** Its code. */
  code?: string
  outcome: WorkDesignOutcome
  /** Why it was dropped. */
  reason?: string
  /**
   * The member was BUILT when it was designed (completed, or its pieces registered): its design change lives in
   * the run card's design, never in its own slot until development built it.
   */
  built?: boolean
}

/** A container's own unit: what of its own requirements it builds, and what its members deliver instead. */
export interface WorkPlanOwnUnit {
  /** The container's id — the own unit's card. */
  card: string
  code?: string
  /** The ids of the container's own requirements the own unit builds (none: its narrative alone). */
  requirements?: string[]
  /** The ids of the container's own requirements its members deliver — left out of the own unit. */
  covered?: string[]
}

/**
 * A run's plan — the `plan` document of a work card (`WORK_PLAN_VERSION`).
 *
 * A spec's plan orders its members and records the decisions they share; an improvement's or a
 * standalone feature's plan selects the shortest set of steps from the engine's step catalogue and
 * the pieces they change. `steps` and `helpers` are catalogue keys, validated by the engine.
 */
export interface WorkPlan {
  version: number
  /** The members, in build order (a container's plan; the cards a planned run changes). */
  members?: WorkPlanMember[]
  /** New members the run files before it builds them (a standalone feature's scope). */
  drafts?: WorkPlanDraft[]
  /** The selected step keys, in catalogue order. */
  steps: string[]
  /** The pieces the run changes. */
  targets?: WorkPlanTarget[]
  /** The helper step keys the run adds (widget, requirements, task). */
  helpers?: string[]
  /** Why this plan — in the product's language. */
  rationale?: string
  /** The design decisions the members share (a spec's plan). */
  decisions?: string[]
  notes?: string[]
  /** How the members and targets ended, written as the run closes. */
  outcomes?: WorkPlanOutcome[]
  /**
   * The implementation in batches, in run order (a spec's or a standalone feature's run): each a set of
   * units built in one combined pass, the improvements' planned run, or task runs. Absent — a plan written
   * before batches (the run builds its units together, then the improvements, then the tasks).
   */
  batches?: WorkPlanBatch[]
  /** The container's own unit, when its own requirements are built (a batch holds it, `own: true`). */
  own?: WorkPlanOwnUnit
  /**
   * The index of the first batch a budget stop left unstarted: the run stopped at that batch boundary, and
   * the next start (a Retry, Run unfinished) continues with those batches.
   */
  halted?: number
  /**
   * The design decisions a planned run's development reads (written by `vib:work:design`): the run builds in
   * batches (`batches`) — a standalone feature.
   */
  batching?: boolean
  /** The feature's scope drew nothing: it is built from its own text, as its own unit. */
  ownScope?: boolean
  /** The feature's requirement ids its scope's members cover — the rest is its own unit's. */
  covered?: string[]
  /** Nothing of the feature's own is built by this run (a re-run whose own unit completed, or left it out). */
  noOwn?: boolean
  /** The members of a run without batches are built in ONE combined pass (two or more of them). */
  combined?: boolean
  /** That pass's units, by code, in run order — the ones its design left standing. */
  passUnits?: string[]
  /** How each member's design ended — designed, or dropped with the reason. */
  designs?: WorkPlanDesignOutcome[]
  /**
   * The slices the card is built in, in build order: written by its design, followed — or reworked — by its
   * development, each with how it ended. A plan of slices has no `steps`.
   */
  slices?: WorkPlanSlice[]
  /** The changes of the slices after the plan was first written, oldest first, the last `WORK_PLAN_REWORKS_MAX`. */
  reworks?: WorkPlanRework[]
}

/** One operation of a task — names, statuses, counts and backup ids; NEVER a value. */
export interface TaskOperation {
  /** Stable within the task: `op-1`, `op-2`, … */
  id: string
  kind: TaskOperationKind
  /** The variable's or secret's name, the table, the backup's label. */
  name: string
  status: TaskOperationStatus
  /** The backup taken before a change, or the one restored. */
  backupId?: string
  /** Rows read or changed. */
  rows?: number
  /** What happened, in the product's language — never a value. */
  note?: string
}

/** The `operations` document of a task card (`TASK_OPERATIONS_VERSION`). */
export interface TaskOperations {
  version: number
  operations: TaskOperation[]
  /**
   * The person's answers to the questions the task's design asked, by confirmation id
   * (`task:<card>:<kind>:<name>`) — `true` a yes. What the task's development carries into its own answers.
   */
  answers?: Record<string, boolean>
}

/** What a task run reports back when it ends. */
export interface TaskReport {
  /** One paragraph, in the product's language. */
  summary: string
  operations: TaskOperation[]
  warnings?: string[]
}

/** One proposal on a card's `proposals` document. */
export interface WorkProposal {
  /** Stable within the document: `p-1`, `p-2`, … */
  id: string
  kind: WorkProposalKind
  title: string
  summary?: string
  /** The work type the proposed card would get. */
  type?: string
  /** Existing cards the proposal moves (ids). */
  cards?: string[]
  /** Stated requirement ids the proposal takes along. */
  requirements?: string[]
  status: WorkProposalStatus
  /** Why — the analysis's own reading. */
  reason?: string
}

/** The `proposals` document of a card (`WORK_PROPOSALS_VERSION`): a feature's focus split, a spec's derived members. */
export interface WorkProposals {
  version: number
  items: WorkProposal[]
}

/** One member of a container, as the container's overview tells it. */
export interface ContainerSummaryChild {
  /** The member card's code. */
  code: string
  /** The member's planning type key (`viable:user-story`, `viable:feature`, …). */
  type: string
  /** The member's title. */
  title: string
  /** What the member is and does — one or two sentences, in the product's language. */
  summary: string
}

/**
 * One integration requirement of a container: what several members must do TOGETHER for the container to
 * work. Development hands it to the units it binds, and the container's alignment marks it met or unmet. A
 * person may reword `text`; `id` and `codes` are fixed.
 */
export interface ContainerIntegration {
  /** Stable within the summary: `i-1`, `i-2`, … */
  id: string
  /** The requirement, in the product's language. */
  text: string
  /** The codes of the members it binds. */
  codes: string[]
  /** Set by development's alignment: whether what was built meets it. Absent before development. */
  met?: boolean
  /** Why it is met or unmet — alignment's own note. */
  note?: string
}

/**
 * A container's overview — the `summary` document of a spec or a feature (`CONTAINER_SUMMARY_VERSION`).
 *
 * Written bottom-up at design (features first, then the spec over them), refreshed by development's
 * alignment, which marks each integration requirement met or unmet.
 */
export interface ContainerSummary {
  version: number
  /** The container's members, in build order. */
  children: ContainerSummaryChild[]
  /** What the members must do together. */
  integration: ContainerIntegration[]
  /** When the summary was last revised (ISO 8601). */
  revisedAt?: string
}

/** One feature of a grouped spec: one capability for one role. */
export interface SpecGroupingFeature {
  title: string
  /** The role's area key. */
  area: AreaKey
  /** The capability, in one sentence. */
  capability: string
  /** The cards (codes, or draft references) it holds. */
  cards: string[]
}

/** One spec of a grouping answer. */
export interface SpecGroupingSpec {
  title: string
  summary: string
  /** The cards (codes, or draft references) it holds directly. */
  cards: string[]
  features: SpecGroupingFeature[]
}

/**
 * How coherent requirements are grouped into specs (init, conversion). A spec holds TWO OR MORE cards
 * the grouping judged coherent — never one; whatever it does not hold is loose.
 */
export interface SpecGrouping {
  specs: SpecGroupingSpec[]
  /**
   * The cards (codes, or draft references) no spec holds: a group of one, or a card the grouping judged
   * unrelated to the rest. Filed as themselves and implemented independently. Absent on a grouping
   * recorded before it was named — every card no spec names is loose then too.
   */
  loose?: string[]
}

/** Where one loose planned card goes on Run all. */
export interface LooseCardPlacement {
  /** The loose card's id. */
  card: string
  /** The existing container (spec or feature) id; `null` places it in the new spec. */
  container: string | null
  /** Its position among the container's members. */
  order: number
  reason?: string
}

/** The new spec a Run all files for the cards no existing container fits. */
export interface LooseCardNewSpec {
  title: string
  summary: string
}

/**
 * The architect's assignment of every loose planned card for Run all — existing specs run first, the new
 * spec after them, then the cards that run on their own.
 */
export interface LooseCardAssignment {
  /** The cards placed into a spec or a feature: an existing one, or the new spec (`container: null`). */
  placements: LooseCardPlacement[]
  /** Present when any placement goes to the new spec — formed only for two or more cards. */
  newSpec?: LooseCardNewSpec | null
  /**
   * The loose cards (ids) that run ON THEIR OWN — no spec is formed for them (a card fitting no
   * container and no other card) — after every spec, one by one, in this order.
   */
  loose?: string[]
}

/** A card free-flight triage files as the person's own. */
export interface TriageCardDraft {
  /** The work type; the type check decides when absent. */
  type?: string
  title: string
  description?: string
}

/** What free-flight triage decided about a request. */
export interface TriageResult {
  kind: TriageKind
  /** The cards to file — `card` only. */
  cards?: TriageCardDraft[]
  /** The person asked for the work to run at once. */
  runNow: boolean
  reason: string
}

/**
 * The type check's answer on a card's text: the work type that fits it better, and why. Both absent
 * when the card's type fits.
 */
export interface TypeFitAnswer {
  type?: string
  typeReason?: string
}
