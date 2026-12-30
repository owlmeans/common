import type { FlowPrerequisiteKind, FlowRecordReach, FlowStepActor } from './types.js'

/** Every {@link FlowStepActor}, for a schema's `enum`. */
export const FLOW_STEP_ACTORS: readonly FlowStepActor[] = Object.freeze(['person', 'system', 'agent', 'worker'])

/** Every {@link FlowPrerequisiteKind}, for a schema's `enum`. */
export const FLOW_PREREQUISITE_KINDS: readonly FlowPrerequisiteKind[] = Object.freeze(['record', 'config', 'credential', 'seed'])

/** Every {@link FlowRecordReach}, for a schema's `enum`. */
export const FLOW_RECORD_REACHES: readonly FlowRecordReach[] = Object.freeze(['mount', 'endpoints', 'private'])

/** The prefix of a plan item that audits one hop of the flow contract: `hop:<flow>#<n>`. */
export const FLOW_HOP_PREFIX = 'hop:'

/** An entity's creator when a seed that runs before any flow writes its first record (`FlowContractEntity.creator`). */
export const FLOW_SEED_CREATOR = 'seed'
