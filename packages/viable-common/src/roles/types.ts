import type { ExecutionEffort } from '@owlmeans/llm-common'
import type { ModelRole } from '../execution/consts.js'
import type { Handoff, SkillSelection, ToolGrant, WriteScope } from '../synapse/types.js'
import type {
  ActionAuthentication, ActionDelivery, ActionExecution, ActionStateStore, ActionTrigger, AgentRole, DiagnosisVerdict, FixResult,
  PermissionClass, PermissionScope,
} from './consts.js'

export interface RoleDefinition {
  role: AgentRole
  title: string
  /** Who it is and what it answers for, in one paragraph. */
  mission: string
  modelRole: ModelRole
  tools: ToolGrant[]
  skills: Required<SkillSelection>
  write?: WriteScope
  effort?: ExecutionEffort
}

export interface ActionRetries {
  max: number
  backoff?: string
}

export interface ActionState {
  /** Its progress is stored and can be read while it runs. */
  tracked: boolean
  store?: ActionStateStore
  retries?: ActionRetries
  /** What makes a second delivery of the same request harmless. */
  idempotency?: string
}

export interface ActionGate {
  permission: string
  defaultClass: PermissionClass
  scope?: PermissionScope
}

/** Authentication and authorization of one action. */
export interface ActionSecurity {
  authentication: ActionAuthentication
  guard?: string
  gate?: ActionGate
  /** Its records belong to an organization. */
  tenanted?: boolean
  /** Access is granted per record. */
  recordGrants?: boolean
  notes?: string
}

/** How one action of the product is performed. */
export interface ActionDecision {
  /** Stable within the card: `submit-order`. */
  action: string
  title: string
  trigger: ActionTrigger
  /** The app and area it is started from. */
  app?: string
  area?: string
  execution: ActionExecution
  /** The endpoint, socket or job that carries it, by alias, and how it is called. */
  alias?: string
  method?: string
  path?: string
  /** Entities it reads and changes, by key. */
  reads?: string[]
  writes?: string[]
  state?: ActionState
  delivery: ActionDelivery
  security: ActionSecurity
  packages?: string[]
  /** The pattern it follows, and why where that is not obvious. */
  pattern?: string
}

/** One thing a layer has to do for a card. */
export interface TouchItem {
  what: string
  detail?: string
  /** A statement that is true only once it is done. */
  doneWhen: string
  files?: string[]
}

/** What every app of the project shares on the server. */
export interface BackendTouch {
  datalayer: TouchItem[]
  model: TouchItem[]
  service: TouchItem[]
}

export interface AppTouch {
  app: string
  endpoints: TouchItem[]
  security: TouchItem[]
  state: TouchItem[]
  interaction: TouchItem[]
  screens: TouchItem[]
  navigation: TouchItem[]
  components: TouchItem[]
  transitions: TouchItem[]
}

export interface PackageChoice {
  name: string
  /** The package of the target it goes to. */
  area: string
  why: string
}

/** Where a design lands in the code, layer by layer. An empty list is a layer the card does not touch. */
export interface TouchMap {
  common: TouchItem[]
  backend: BackendTouch
  apps: AppTouch[]
  packages: PackageChoice[]
}

/** The architect's sheet, the `actions` document of a card: every action it needs, and where the design lands. */
export interface ActionSheet {
  version: number
  actions: ActionDecision[]
  notes?: string[]
  touch?: TouchMap
}

export interface FixChange {
  files: string[]
  summary: string
}

/** One attempt to make a failing test pass. */
export interface FixAttempt {
  n: number
  /** The full testing cycle it belongs to. */
  cycle: number
  at: string
  /** The test, by record key or file and name. */
  test: string
  /** The failure without its moving parts: the same failure has the same signature. */
  signature: string
  failure: string
  verdict: DiagnosisVerdict
  diagnosis: string
  change?: FixChange
  result?: FixResult
}

/** The `fix-ledger` document of a card — read before every diagnosis, so no fix is tried twice. */
export interface FixLedger {
  version: number
  attempts: FixAttempt[]
}

export interface StepHandoff {
  step: string
  role: AgentRole
  app?: string
  at: string
  handoff: Handoff
}

/** The `handoff` document of a card: what each step of its last run told the next ones. */
export interface HandoffDocument {
  version: number
  runId: string
  steps: StepHandoff[]
}
