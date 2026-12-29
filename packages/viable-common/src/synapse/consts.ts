/** How a synapse plans its step. */
export enum StepMode {
  /** The agent submits a plan first; an auditor confirms every item before the step may end. */
  Planned = 'planned',
  /** The plan is given by the step itself: one structured answer, audited without a model call. */
  Fixed = 'fixed',
  /** A conversation with a person: no plan gate and no audit. */
  Chat = 'chat',
}

/**
 * How an activation or a flow ended. A step may declare more (`StepSpec.outcomes`) — a value a transition reads is
 * any string, and these are the ones every step can end with.
 */
export enum StepOutcome {
  Done = 'done',
  /** Its cycles are spent; what is unfinished is listed in the plan. */
  Partial = 'partial',
  /** A decision, a capability or a contradiction stands in the way — the reason says which. */
  Blocked = 'blocked',
  /** Two pushbacks in a row named the same findings and nothing was written in between. */
  Stalled = 'stalled',
  /** The context or time budget ran out before the plan was finished. */
  Exhausted = 'exhausted',
  Failed = 'failed',
  Stopped = 'stopped',
  /** Waiting for a person's answer. */
  Parked = 'parked',
  /** Its condition said it is not needed. */
  Skipped = 'skipped',
}

export enum PlanItemState {
  Pending = 'pending',
  InProgress = 'in-progress',
  /** The worker says it is finished; only the auditor makes it `done`. */
  Claimed = 'claimed',
  Done = 'done',
  /** Left out on purpose, with a reason. */
  Dropped = 'dropped',
  /** Cannot be finished here, with a reason. */
  Blocked = 'blocked',
}

/** Who put an item on the plan. */
export enum PlanItemOrigin {
  /** The step's own plan, or one item per element of its input. */
  Spec = 'spec',
  Agent = 'agent',
  Audit = 'audit',
  Validator = 'validator',
  Person = 'person',
}

/** The cycles an activation goes through until its plan is confirmed. */
export enum CycleKind {
  Work = 'work',
  Audit = 'audit',
  Validate = 'validate',
}

export enum AuditDepth {
  /** Deterministic: the outputs fit their schemas and no item is open. */
  Schema = 'schema',
  /** One structured question to the auditor. */
  Light = 'light',
  /** The auditor reads what was written before it answers. */
  Full = 'full',
}

/** When a step may ask a person. */
export enum HumanPolicy {
  Never = 'never',
  /** Only when nothing else can unblock it. */
  Blocked = 'blocked',
  Free = 'free',
}

/** What a tool does to the world — what the scheduler and the plan gate decide by. */
export enum ToolEffect {
  Read = 'read',
  Write = 'write',
  /** Runs something in the slot: a build, a test, a script. */
  Exec = 'exec',
  /** Reaches outside the slot. */
  External = 'external',
  /** Moves the activation itself: plan, note, submit, finish. */
  Control = 'control',
}

/** The parts of a target a step may write, resolved to paths by the target's own layout. */
export enum SourceArea {
  Common = 'common',
  Backend = 'backend',
  Api = 'api',
  Worker = 'worker',
  Web = 'web',
  /** The test trees of the packages. */
  Tests = 'tests',
  Docs = 'docs',
  /** The target's own agent guidance and memory. */
  Guidance = 'guidance',
}

/** How a context part reaches the prompt. */
export enum ContextForm {
  Text = 'text',
  Json = 'json',
  /** A summary and an index of its sections; the body is read with a tool. */
  Digest = 'digest',
  /** Only its name and how to read it. */
  Ref = 'ref',
}

export enum ValidatorCost {
  Cheap = 'cheap',
  Build = 'build',
  Model = 'model',
  Live = 'live',
}

export enum FindingSeverity {
  Error = 'error',
  Warn = 'warn',
}

export enum JournalKind {
  Note = 'note',
  Decision = 'decision',
  Write = 'write',
  /** What it ran and how that ended, as the engine saw it. */
  Run = 'run',
  Question = 'question',
  Answer = 'answer',
  Pushback = 'pushback',
  Spawn = 'spawn',
  Summary = 'summary',
  Steer = 'steer',
}

/** The outcomes of a set of children, from best to worst — a fan-out ends as its worst child did. */
export const OUTCOME_ORDER: readonly string[] = Object.freeze([
  StepOutcome.Skipped, StepOutcome.Done, StepOutcome.Partial, StepOutcome.Exhausted, StepOutcome.Stalled,
  StepOutcome.Blocked, StepOutcome.Failed, StepOutcome.Parked, StepOutcome.Stopped,
])

/** The item states that need no more work. */
export const PLAN_ITEM_SETTLED: readonly PlanItemState[] = Object.freeze([PlanItemState.Done, PlanItemState.Dropped])
