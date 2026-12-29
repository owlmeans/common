import type { FlowPrerequisiteKind, FlowStepActor } from './types.js'

/** Every {@link FlowStepActor}, for a schema's `enum`. */
export const FLOW_STEP_ACTORS: readonly FlowStepActor[] = Object.freeze(['person', 'system', 'agent', 'worker'])

/** Every {@link FlowPrerequisiteKind}, for a schema's `enum`. */
export const FLOW_PREREQUISITE_KINDS: readonly FlowPrerequisiteKind[] = Object.freeze(['record', 'config', 'credential', 'seed'])
