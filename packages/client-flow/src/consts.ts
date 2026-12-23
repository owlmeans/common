
export const DEFAULT_ALIAS = 'flow'

export const FLOW_STATE = 'state:flow'

export const EXTRA_FLOW = 'extra-flow'

export const REHACK_MOD = '__redirect'

/**
 * The record id a suspended landing is stored under, in the SAME resource `EXTRA_FLOW` uses —
 * a side-band slot, never the live `FlowService.flow` and never the `?flow=` query parameter.
 *
 * The id of an application at the root. An application its host serves under a base keeps its own
 * record, `resume-flow:<base>` (`resume-flow:/admin`): the resource is the browser's storage of the
 * whole origin, and a landing one application saved names a screen another application lacks.
 */
export const RESUME_FLOW = 'resume-flow'

/**
 * Present (and `true`) on a line whose suspended landing carries the destination's path
 * parameters (`SuspendedLanding.params`) and keeps one record per application base. A caller that
 * may run on an older line reads it before handing `params` over:
 * `Reflect.get(clientFlow, 'LANDING_CARRIES_PARAMS') === true`.
 */
export const LANDING_CARRIES_PARAMS = true
