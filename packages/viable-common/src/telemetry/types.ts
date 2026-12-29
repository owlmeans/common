import type { CycleKind } from '../synapse/consts.js'
import type { ContextPartRef, Handoff, JournalEntry, Pushback, StepPlan } from '../synapse/types.js'
import type { FlowDocument, FlowValue } from '../flow/types.js'
import type { KnowledgeProfile } from '../records/types.js'
import type { FlowEventKind, FlowRunStatus, FlowTrigger } from './consts.js'

export interface TokenUsage {
  calls: number
  input: number
  output: number
  /** Of the input, what the provider's cache served. */
  cached: number
  /** Of the input, what was written to the provider's cache, which costs more than reading it. Absent when nothing was. */
  written?: number
  /** Of the output, what the model thought. */
  reasoning: number
}

// Kept as a type: an index of plain keys.
/** Tokens per model id. */
export type UsageByModel = Record<string, TokenUsage>

export interface ToolUsage {
  calls: number
  failures: number
  ms: number
}

export interface FailureCounts {
  model: number
  tool: number
  retries: number
}

/** One cycle of an activation. */
export interface CycleRecord {
  n: number
  kind: CycleKind
  episode: number
  startedAt: string
  ms: number
  rounds?: number
  /** `passed`, or why it was sent back. */
  verdict?: string
  pushback?: Pushback
}

/** One stored flow document. */
export interface FlowSchemaRecord {
  id?: string
  hash: string
  flow: string
  title: string
  /** The engine that published it. */
  engine: string
  doc: FlowDocument
  /** Composed by an orchestrator at run time. */
  composed?: boolean
  /** The one new runs of this alias use. */
  current?: boolean
  createdAt: string
}

export interface FlowStarter {
  profileId?: string
  channel?: string
}

export interface FlowInvocation {
  at: string
  endedAt?: string
  trigger: FlowTrigger
}

export interface CycleCounts {
  work: number
  audit: number
  validate: number
}

export interface FlowTotals {
  usage: UsageByModel
  activations: number
  cycles: CycleCounts
  /** Times a step that wanted to end was sent back, by who did it. */
  pushbacks: Record<string, number>
  failures: FailureCounts
  toolCalls: number
  waitMs: number
}

/** One start of a flow, from its beginning to its end. */
export interface FlowRunRecord {
  id?: string
  /** The pipeline run it is; starts of one card share it. */
  runId: string
  /** Counts the starts under one run id. */
  seq: number
  flow: string
  /** The hash of the document it is bound to. */
  schema: string
  projectId?: string
  entityId?: string
  cardId?: string
  cardCode?: string
  starter?: FlowStarter
  trigger: FlowTrigger
  status: FlowRunStatus
  outcome?: string
  reason?: string
  startedAt: string
  endedAt?: string
  invocations: FlowInvocation[]
  profile?: KnowledgeProfile
  totals: FlowTotals
}

export interface ActivationInputs {
  goal?: string
  parts: ContextPartRef[]
}

/**
 * One visit of a node — a synapse's whole memory and what the Research panel shows of it. A new episode, a resumed
 * run and a restarted process all go on from this record.
 */
export interface FlowActivationRecord {
  /** `<frame run id>#<seq>.<node>.<visit>`, and `/s<n>` for a sub-agent: a later start of the run has ids of its own. */
  id: string
  /** The run it belongs to: the root's run id and start. */
  run: string
  seq: number
  /** The frame it is a visit of. */
  frame: string
  flow: string
  node: string
  visit: number
  /** The element or branch its frame runs for. */
  key?: string
  /** A node kind, or a sub-agent. */
  kind: string
  parent?: string
  step?: string
  title?: string
  role?: string
  projectId?: string
  cardId?: string
  app?: string
  status: FlowRunStatus
  outcome?: string
  reason?: string
  startedAt: string
  endedAt?: string
  waitMs: number
  inputs?: ActivationInputs
  /** The elements a fan-out runs for, kept so a resumed run fans out over the same ones. */
  items?: FlowValue[]
  plan?: StepPlan
  journal: JournalEntry[]
  cycles: CycleRecord[]
  episodes: number
  usage: UsageByModel
  tools: Record<string, ToolUsage>
  failures: FailureCounts
  escalated?: boolean
  outputs?: Record<string, FlowValue>
  handoff?: Handoff
  error?: string
}

export interface FlowEventRecord {
  id?: string
  run: string
  activation: string
  at: string
  kind: FlowEventKind
  name?: string
  ms?: number
  data?: Record<string, FlowValue>
}

/** Which step of which run a model call was made for. */
export interface FlowTraceRef {
  run: string
  seq: number
  activation: string
  step?: string
  role?: string
  cycle?: number
  cycleKind?: CycleKind
}
