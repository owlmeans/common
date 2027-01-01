import type { WorkcardCapabilityKind } from '../capabilities/types.js'

/** The needs whose work outlasts a request: whatever a language model answers. */
export const LONG_WORK_NEED_KINDS: readonly WorkcardCapabilityKind[] = Object.freeze<WorkcardCapabilityKind[]>(['model', 'agents'])

/** The start of a step's endpoint that names a job (`job:<name>`), never a request. */
export const LONG_WORK_JOB_PREFIX = 'job:'

/** The method of a call that only reads. */
export const LONG_WORK_READ_METHOD = 'GET'
