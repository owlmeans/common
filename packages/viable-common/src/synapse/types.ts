import type { ExecutionEffort } from '@owlmeans/llm-common'
import type { ModelRole } from '../execution/consts.js'
import type { FlowBinding, FlowValue } from '../flow/types.js'
import type { RecordKind } from '../records/consts.js'
import type { AgentRole } from '../roles/consts.js'
import type {
  AuditDepth, ContextForm, FindingSeverity, HumanPolicy, JournalKind, PlanItemOrigin, PlanItemState, SourceArea, StepMode,
} from './consts.js'

/** One item of a step's plan, as its schema or its agent states it. */
export interface PlanItemSpec {
  /** Stable within the plan; given by the engine when absent. */
  id?: string
  title: string
  /** What it is for, when the title does not say it. */
  intent?: string
  /** What the auditor checks: a statement that is true only once the item is finished. */
  doneWhen: string
}

export interface PlanItem extends PlanItemSpec {
  id: string
  origin: PlanItemOrigin
  state: PlanItemState
  /** What the worker claims it with, then what the auditor confirmed it by. */
  evidence?: string
  /** Why it was dropped, is blocked, or was sent back. */
  reason?: string
}

export interface StepPlan {
  /** How the step will be done, in a few sentences. */
  approach?: string
  items: PlanItem[]
  /** Counts the changes. */
  revision: number
}

/**
 * One plan item per element of an input, so nothing the design named can be skipped unseen. The texts take the
 * element's own fields as `{path}`.
 */
export interface PlanSeed {
  from: FlowBinding
  /** The element's field that names it; its index when absent. */
  key?: string
  title: string
  intent?: string
  doneWhen: string
}

export interface StepPlanSpec {
  fixed?: PlanItemSpec[]
  seeds?: PlanSeed[]
  /** The most items the agent may plan. */
  max?: number
}

/** One input of a step: where it comes from, and how much of the prompt it may take. */
export interface InputSpec extends FlowBinding {
  name: string
  title?: string
}

export interface OutputSpec {
  name: string
  format: 'json' | 'markdown'
  description: string
  /** A JSON output's schema. */
  schema?: Record<string, unknown>
  required?: boolean
}

/** A bundle or a single tool a step is given; `ops` narrows a dispatcher tool. */
export interface ToolGrant {
  use: string
  ops?: string[]
}

/** What a step may write. Absent is nothing. */
export interface WriteScope {
  sources?: SourceArea[]
  /** More paths, as globs from the project's root. */
  globs?: string[]
  records?: RecordKind[]
  cards?: boolean
  memory?: boolean
  /** Its own disposable folder. */
  scratch?: boolean
}

export interface ValidatorRef {
  use: string
  options?: Record<string, FlowValue>
}

export interface AuditSpec {
  depth: AuditDepth
  role?: AgentRole
}

export interface HumanSpec {
  ask: HumanPolicy
  /** The most questions of one activation. */
  questions?: number
}

export interface SpawnSpec {
  parallel: number
  depth: number
  /** The catalogue steps it may start; an inline sub-step is always allowed. */
  steps?: string[]
}

export interface StepLimits {
  /** Model rounds of one episode. */
  rounds?: number
  /** Pushbacks before the activation ends as it is. */
  cycles?: number
  episodes?: number
  minutesPerItem?: number
  /** The transcript size, in tokens, past which a new episode starts. */
  tokens?: number
  /** One more episode on the role's next model once the step stalls. */
  ladder?: boolean
}

export interface SkillSelection {
  /** In the prompt from the start. */
  pinned?: string[]
  /** Listed by name and loaded on demand. */
  offered?: string[]
}

/** The whole configuration of one synaptic agent. */
export interface StepSpec {
  /** Catalogue id, e.g. `design.analysis`. */
  step: string
  title: string
  role: AgentRole
  /** What it is for — an intent, never a procedure. */
  goal: string
  /** Which parts of the stack, blueprint and case guidance reach it. */
  tags: string[]
  mode?: StepMode
  plan?: StepPlanSpec
  inputs: InputSpec[]
  outputs: OutputSpec[]
  /** Outcomes of its own, besides the ones every step may end with. */
  outcomes?: string[]
  /** Added to its role's tools. */
  tools?: ToolGrant[]
  skills?: SkillSelection
  write?: WriteScope
  audit?: AuditSpec
  validators?: ValidatorRef[]
  human?: HumanSpec
  spawn?: SpawnSpec
  limits?: StepLimits
  effort?: ExecutionEffort
}

/** The parts of a step a flow's node may set for itself. */
export interface StepOverride extends Partial<Pick<StepSpec,
  'title' | 'goal' | 'tags' | 'plan' | 'write' | 'audit' | 'validators' | 'human' | 'spawn' | 'limits' | 'effort'>> {
  /** Added to the step's own inputs; one of the same name replaces it. */
  inputs?: InputSpec[]
  tools?: ToolGrant[]
}

/** A step with everything its role gives it — what a stored flow document holds. */
export interface ResolvedStep extends StepSpec {
  mode: StepMode
  modelRole: ModelRole
  /** What the role is, in one paragraph. */
  mission: string
  tools: ToolGrant[]
  skills: Required<SkillSelection>
  audit: AuditSpec
  human: HumanSpec
  limits: Required<Omit<StepLimits, 'ladder'>> & Pick<StepLimits, 'ladder'>
}

export interface Finding {
  /** The same finding has the same key in every cycle. */
  key: string
  severity: FindingSeverity
  /** A path, a record or an output. */
  where?: string
  message: string
  /** What would close it. */
  fix?: string
}

/** One item the auditor or the gate sends back. */
export interface PushbackItem {
  id: string
  state: PlanItemState
  todo: string
}

/** Why an activation that wanted to end goes on. */
export interface Pushback {
  /** `outputs`, `plan`, `audit`, or the validator's id. */
  by: string
  items: PushbackItem[]
  findings: Finding[]
  /** The message the agent received. */
  text: string
}

export interface HandoffDecision {
  what: string
  why: string
  /** Decided without the person who should have. */
  assumed?: boolean
}

// Kept as a type: a closed string union, written as literals by every producer.
export type HandoffSourceKind = 'file' | 'record' | 'document' | 'web' | 'test' | 'command' | 'person'

export interface HandoffSource {
  kind: HandoffSourceKind
  ref: string
}

/** What a step tells the ones after it. Every claim names where it comes from. */
export interface Handoff {
  did: string[]
  decisions: HandoffDecision[]
  /** Where it left what was asked, and why. */
  deviations: string[]
  files: string[]
  /** What it left open. */
  open: string[]
  sources: HandoffSource[]
}

/** One line of an activation's memory — what a new episode is told. */
export interface JournalEntry {
  n: number
  at: string
  kind: JournalKind
  text: string
  /** A write's path and hashes, a question's id, a child's id. */
  data?: Record<string, FlowValue>
}

/** One part of the context a step was given. */
export interface ContextPartRef {
  name: string
  from: string
  ref: string
  form: ContextForm
  chars: number
  /** It did not fit its budget; the prompt says how to read the rest. */
  shortened?: boolean
  /** Its source does not exist; the prompt names what stands in for it. */
  absent?: boolean
}
