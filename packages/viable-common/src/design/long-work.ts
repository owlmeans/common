import { workcardCapabilitiesHelper } from './capabilities.js'
import type { WorkcardCapabilityNeed } from './capabilities/types.js'
import { LONG_WORK_JOB_PREFIX, LONG_WORK_NEED_KINDS, LONG_WORK_READ_METHOD } from './long-work/consts.js'
import type { WorkcardLongStep, WorkcardLongWorkHelper } from './long-work/types.js'
import type { WorkcardDesign } from './types.js'

/** See {@link WorkcardLongWorkHelper}. */
export const createWorkcardLongWorkHelper = (): WorkcardLongWorkHelper => {
  type Read = Pick<WorkcardDesign, 'flow' | 'capabilities'>

  /** The model and agents needs something of the application meets, or may still meet. */
  const needsOf = (design: Read): WorkcardCapabilityNeed[] => {
    const nowhere = new Set([
      ...workcardCapabilitiesHelper.blockedNeedsOf(design), ...workcardCapabilitiesHelper.refusedNeedsOf(design),
    ].map(need => need.key))

    return workcardCapabilitiesHelper.capabilitiesOf(design).needs
      .filter(need => LONG_WORK_NEED_KINDS.includes(need.kind) && !nowhere.has(need.key))
  }

  /** A step's id as it is compared: the card it names, where it names one, and the step — without the marks around it. */
  const partsOf = (raw: string): { unit?: string, step: string } => {
    const id = raw.replace(/[`[\]\s]/g, '').replace(/^hop:/i, '')
    const dot = id.lastIndexOf('.')

    return dot > 0 ? { unit: id.slice(0, dot), step: id.slice(dot + 1) } : { step: id }
  }

  const stepsOf = (design: Read): Array<Omit<WorkcardLongStep, 'need'>> => (design.flow?.flows ?? []).flatMap(flow =>
    (flow.steps ?? []).map((step, index) => {
      const unit = flow.unit != null && flow.unit !== '' ? flow.unit : undefined

      return { id: `${unit != null ? `${unit}.` : ''}${flow.id}#${index + 1}`, flow: flow.id, at: index + 1, ...(unit != null ? { unit } : {}), step }
    }))

  /** Whether an endpoint, named by its method and path or by its alias, only reads. */
  const reads = (design: Partial<Pick<WorkcardDesign, 'api'>>, endpoint: string): boolean => {
    const method = /^([A-Za-z]+)\s+\//.exec(endpoint)?.[1]
      ?? (design.api ?? []).flatMap(group => group.endpoints ?? []).find(item => item.alias === endpoint || item.path === endpoint)?.method

    return method?.toUpperCase() === LONG_WORK_READ_METHOD
  }

  const requestStepsOf: WorkcardLongWorkHelper['requestStepsOf'] = design => {
    if (design?.flow == null) return []
    const steps = stepsOf(design)
    const found = new Map<string, WorkcardLongStep>()
    for (const need of needsOf(design)) {
      for (const hop of need.hops ?? []) {
        const named = partsOf(hop)
        // An id written before its card was joined with others is its first card's: the one the need belongs to.
        const card = named.unit ?? need.units?.[0]
        for (const each of steps) {
          if (`${each.flow}#${each.at}` !== named.step || (each.unit != null && card != null && each.unit !== card)) continue
          const endpoint = each.step.endpoint?.trim() ?? ''
          if (each.step.actor === 'worker' || endpoint === '' || endpoint.startsWith(LONG_WORK_JOB_PREFIX) || reads(design, endpoint)) continue
          // The step that starts the work and the worker's step right after it: the work is a job's.
          if (steps.some(next => next.flow === each.flow && next.unit === each.unit && next.at === each.at + 1 && next.step.actor === 'worker')) continue
          if (!found.has(each.id)) found.set(each.id, { need, ...each })
        }
      }
    }

    return steps.flatMap(each => found.get(each.id) ?? [])
  }

  const unplacedNeedsOf: WorkcardLongWorkHelper['unplacedNeedsOf'] = design =>
    design != null && stepsOf(design).length > 0 ? needsOf(design).filter(need => (need.hops ?? []).length === 0) : []

  return { requestStepsOf, unplacedNeedsOf }
}

export const workcardLongWorkHelper = createWorkcardLongWorkHelper()
