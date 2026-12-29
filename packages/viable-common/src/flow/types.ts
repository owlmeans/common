import type { ExecutionEffort } from '@owlmeans/llm-common'
import type { ContextForm, ToolEffect } from '../synapse/consts.js'
import type { ResolvedStep, StepOverride, ToolGrant } from '../synapse/types.js'
import type { BindingSource, ConditionOp, EachMode, FlowNodeKind } from './consts.js'

// Kept as a type: a recursive union.
/** Anything a flow carries: plain data. */
export type FlowValue = string | number | boolean | null | FlowValue[] | { [key: string]: FlowValue }

/** Names a value by where it comes from. */
export interface FlowBinding {
  from: BindingSource
  /**
   * The source's name: a document, an input, a field of the element — or a node (`analysis`, all its outputs), one
   * output of it (`analysis.entities`), or how it ended (`analysis.outcome`, `.reason`, `.handoff`).
   */
  ref: string
  /** A path inside the value. */
  pick?: string
  form?: ContextForm
  /** The most characters it may take in a prompt. */
  budget?: number
  /** Its absence fails the step; otherwise the prompt names what stands in for it. */
  required?: boolean
  /** A constant's value. */
  value?: FlowValue
  /** Read instead when this one gives nothing: where two ways through a flow meet. */
  or?: FlowBinding
}

export interface AllCondition { all: FlowCondition[] }
export interface AnyCondition { any: FlowCondition[] }
export interface NotCondition { not: FlowCondition }
export interface ValueCondition {
  value: FlowBinding
  op: ConditionOp
  to?: FlowValue
}

// Kept as a type: a union.
export type FlowCondition = AllCondition | AnyCondition | NotCondition | ValueCondition

/** Raises the effort or changes a role's model for what runs next. */
export interface Escalation {
  effort?: ExecutionEffort
  /** Model role → the role it answers with instead. */
  roles?: Record<string, string>
  /** The next node only, or the rest of the frame. */
  scope: 'next' | 'rest'
}

export interface FlowEffect {
  escalate?: Escalation
  /** Values the flow keeps for itself, read back as `run` bindings. */
  set?: Record<string, FlowValue>
}

/** One edge: the outcomes it is for, where it goes, and how often it may be taken. */
export interface FlowTransition {
  on: string | string[]
  when?: FlowCondition
  /** A node, or `$done`, `$fail`, `$park`. */
  to: string
  /** Every cycle of a flow passes an edge with a limit; past it the next matching edge is taken. */
  limit?: number
  /** The flow's own outcome when the edge ends it. */
  as?: string
  effect?: FlowEffect
}

export interface FlowNodeBase {
  title?: string
  /** Not met: the node ends `skipped`. */
  when?: FlowCondition
  /** The app it works in; its frame's when absent. */
  app?: string
  transitions: FlowTransition[]
}

export interface SynapseNode extends FlowNodeBase {
  kind: FlowNodeKind.Synapse
  step: string
  override?: StepOverride
}

export interface OperationNode extends FlowNodeBase {
  kind: FlowNodeKind.Operation
  operation: string
  inputs?: Record<string, FlowBinding>
  /** Bound by the host, not by the engine. */
  host?: boolean
  /** Cannot be undone: entered again only when its own marker says it has not run. */
  once?: boolean
}

export interface SubflowNode extends FlowNodeBase {
  kind: FlowNodeKind.Flow
  flow: string
  inputs?: Record<string, FlowBinding>
}

export interface EachNode extends FlowNodeBase {
  kind: FlowNodeKind.Each
  over: FlowBinding
  /** The element's field that names its run; its index when absent. */
  key?: string
  mode: EachMode
  max?: number
  flow: string
  inputs?: Record<string, FlowBinding>
  /** Serial only: the first element that ends with one of these outcomes ends the node. */
  until?: string[]
}

export interface ParallelNode extends FlowNodeBase {
  kind: FlowNodeKind.Parallel
  /** Branch name → its flow. */
  flows: Record<string, string>
  inputs?: Record<string, FlowBinding>
  max?: number
}

export interface ComposeNode extends FlowNodeBase {
  kind: FlowNodeKind.Compose
  /** The route an earlier step submitted. */
  route: FlowBinding
  /** The step group the route may use. */
  group: string
  inputs?: Record<string, FlowBinding>
}

// Kept as a type: a discriminated union.
export type FlowNode = SynapseNode | OperationNode | SubflowNode | EachNode | ParallelNode | ComposeNode

export interface FlowInputSpec {
  name: string
  title?: string
  required?: boolean
}

export interface FlowLimits {
  /** The nodes one frame may enter. */
  total?: number
}

/** A flow: its steps, their inputs and its transitions — data, never code. */
export interface FlowSchema {
  flow: string
  version: 1
  title: string
  description?: string
  inputs: FlowInputSpec[]
  start: string
  nodes: Record<string, FlowNode>
  /** What it returns to the flow that runs it. */
  outputs?: Record<string, FlowBinding>
  limits?: FlowLimits
}

/** A tool as a reader of a flow knows it. */
export interface FlowTool {
  description: string
  effect: ToolEffect
}

/**
 * A flow with everything it can reach: its sub-flows and every step with its role's part — the self-contained
 * document a run is bound to by its hash.
 */
export interface FlowDocument {
  flow: string
  flows: Record<string, FlowSchema>
  /** By the step's use: `<flow>#<node>`, or a catalogue id for what a route or a sub-agent may start. */
  steps: Record<string, ResolvedStep>
  /** The tools each step is offered by its grants and its write scope, by the step's use; a host may have fewer. */
  offers?: Record<string, ToolGrant[]>
  /** What those tools are, by name. */
  tools?: Record<string, FlowTool>
}

/** One step of a composed route. */
export interface FlowRouteStep {
  id: string
  /** A catalogue step or a flow of the group. */
  use: string
  /** What this step is asked for here. */
  note: string
  after?: string[]
  /** The app it works in, when the project has several. */
  app?: string
  /** Go on when it does not finish. */
  optional?: boolean
}

/** What an orchestrator composes. */
export interface FlowRoute {
  goal: string
  why?: string
  steps: FlowRouteStep[]
}

/** How a flow ended — what its parent, or the host's run terminal, reads. */
export interface FlowResult {
  outcome: string
  reason?: string
  outputs: Record<string, FlowValue>
}

/** One movement of a run, for whoever watches it. */
export interface FlowProgress {
  run: string
  flow: string
  /** The frame's path from the root run. */
  path: string
  node: string
  title: string
  index: number
  total: number
  visit: number
  /** The element or branch it runs for. */
  key?: string
  /** The app it works in. */
  app?: string
  state: 'started' | 'ended' | 'parked'
  outcome?: string
}

export interface FlowEdge {
  from: string
  to: string
  on: string[]
  limit?: number
  effects: string[]
  conditional: boolean
}
