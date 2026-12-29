export const ACTION_SHEET_VERSION = 1
export const FIX_LEDGER_VERSION = 1
export const HANDOFF_VERSION = 1

/** Who a synaptic agent is. A role chooses the model role, the tools and the skills it starts from. */
export enum AgentRole {
  Orchestrator = 'orchestrator',
  ProductManager = 'product-manager',
  BusinessAnalyst = 'business-analyst',
  /** Classifiers and formatters: one short answer. */
  Analyst = 'analyst',
  UxDesigner = 'ux-designer',
  UiDesigner = 'ui-designer',
  Architect = 'architect',
  BackendDeveloper = 'backend-developer',
  FrontendDeveloper = 'frontend-developer',
  /** Works across the layers: a fix, a small change, a first scaffold. */
  Developer = 'developer',
  TestEngineer = 'test-engineer',
  Explorer = 'explorer',
  FixArchitect = 'fix-architect',
  Auditor = 'auditor',
  Reviewer = 'reviewer',
  Educator = 'educator',
  /** Tasks: configuration, data, use of the running application. */
  Operator = 'operator',
}

export enum ActionTrigger {
  Person = 'person',
  System = 'system',
  Schedule = 'schedule',
  Webhook = 'webhook',
  Bot = 'bot',
}

/** Where an action's work is done. */
export enum ActionExecution {
  /** In the request that asked for it. */
  Endpoint = 'endpoint',
  WorkerQueue = 'worker-queue',
  ScheduledJob = 'scheduled-job',
}

/** How its result reaches whoever asked. */
export enum ActionDelivery {
  Immediate = 'immediate',
  Polling = 'polling',
  Socket = 'socket',
  /** Nobody waits for it. */
  None = 'none',
}

export enum ActionStateStore {
  Record = 'record',
  Kv = 'kv',
}

export enum ActionAuthentication {
  Guest = 'guest',
  User = 'user',
  Machine = 'machine',
  Bot = 'bot',
}

/** Who holds a permission before anybody grants it. */
export enum PermissionClass {
  Owner = 'owner',
  Member = 'member',
  User = 'user',
  None = 'none',
}

export enum PermissionScope {
  Organization = 'organization',
  Record = 'record',
  Own = 'own',
}

/** What a failed test turned out to be. */
export enum DiagnosisVerdict {
  Fix = 'fix',
  TestWrong = 'test-wrong',
  Rework = 'rework',
  Environment = 'environment',
  /** In what the project may not change: a package, or a file the platform keeps in it. */
  Platform = 'platform',
}

export enum FixResult {
  Passed = 'passed',
  /** The same failure again. */
  Same = 'same',
  /** Another failure of the same test. */
  Moved = 'moved',
  Undone = 'undone',
}
