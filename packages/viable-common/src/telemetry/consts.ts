export enum FlowRunStatus {
  Running = 'running',
  /** Waiting for a person's answer. */
  Parked = 'parked',
  Ended = 'ended',
  /** Its process went away; a later invocation may go on with it. */
  Lost = 'lost',
}

/** What set a run going. */
export enum FlowTrigger {
  Person = 'person',
  /** The run before it handed over. */
  Handover = 'handover',
  Batch = 'batch',
  Schedule = 'schedule',
  Resume = 'resume',
}

/** An activation beside the ones a node's kind names. */
export const SUB_AGENT_KIND = 'sub-agent'

export enum FlowEventKind {
  Tool = 'tool',
  /** A model refused, failed or answered in a shape that could not be used. */
  ModelFailure = 'model-failure',
  /** A provider asked to wait. */
  RateLimit = 'rate-limit',
  Pushback = 'pushback',
  Question = 'question',
  Answer = 'answer',
  Spawn = 'spawn',
  Escalation = 'escalation',
  Steer = 'steer',
  Stop = 'stop',
  Error = 'error',
}

export const FLOW_RUN_RETENTION_DAYS = 180
export const FLOW_EVENT_RETENTION_DAYS = 30
