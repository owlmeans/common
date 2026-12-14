import {
  VIABLE_E2E_DEFAULT, VIABLE_TEST_FROM_STATUSES, VIABLE_TEST_PHASE_OF, ViableWorkcardStatus, ViableWorkcardTransition,
} from './consts.js'
import { CRITERION_MET_STATUSES } from '../acceptance/consts.js'
import type { ViableTestFrom, ViableWorkTally } from './types.js'
import type { ViableVerificationSource, WorkVerificationHelper } from './verification/types.js'

export const createWorkVerificationHelper = (): WorkVerificationHelper => {
  const isObject = (value: unknown): value is Record<string, unknown> =>
    value != null && typeof value === 'object' && !Array.isArray(value)

  const isTestFrom = (status: unknown): status is ViableTestFrom =>
    typeof status === 'string' && (VIABLE_TEST_FROM_STATUSES as readonly string[]).includes(status)

  const defaultOf: WorkVerificationHelper['defaultOf'] = project => {
    const verification = project?.fields?.verification
    const e2e = isObject(verification) ? verification.e2e : undefined

    return typeof e2e === 'boolean' ? e2e : VIABLE_E2E_DEFAULT
  }

  const e2eOf: WorkVerificationHelper['e2eOf'] = (card, project) => {
    const own = card?.fields?.e2e

    return typeof own === 'boolean' ? own : defaultOf(project)
  }

  const testFromOf: WorkVerificationHelper['testFromOf'] = status => {
    if (isTestFrom(status)) {
      return status
    }

    return status === ViableWorkcardStatus.InProgress ? ViableWorkcardStatus.Developed : undefined
  }

  const recordedTestFromOf = (card?: ViableVerificationSource | null): ViableTestFrom | undefined => {
    const recorded = card?.fields?.testFrom

    return isTestFrom(recorded) ? recorded : undefined
  }

  const phaseOf: WorkVerificationHelper['phaseOf'] = (transition, status) => {
    if (transition == null) {
      return undefined
    }
    if (transition === ViableWorkcardTransition.Start && status !== ViableWorkcardStatus.Developed) {
      return undefined
    }

    return Object.hasOwn(VIABLE_TEST_PHASE_OF, transition) ? VIABLE_TEST_PHASE_OF[transition] : undefined
  }

  const count = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined

  const tallyOf: WorkVerificationHelper['tallyOf'] = (acceptance, gaps) => {
    let criteria = 0
    let passing = 0
    for (const flow of acceptance?.flows ?? []) {
      for (const criterion of flow.criteria ?? []) {
        criteria += 1
        if (CRITERION_MET_STATUSES.includes(criterion.status)) {
          passing += 1
        }
      }
    }
    const open = (gaps?.gaps ?? []).filter(gap => gap.status === 'open').length

    return { criteria, passing, gaps: open }
  }

  const recordedTallyOf: WorkVerificationHelper['recordedTallyOf'] = card => {
    const tally = card?.fields?.tally
    if (!isObject(tally)) {
      return undefined
    }
    const criteria = count(tally.criteria)
    const passing = count(tally.passing)
    const open = count(tally.gaps)
    if (criteria == null || passing == null || open == null) {
      return undefined
    }

    return { criteria, passing: Math.min(passing, criteria), gaps: open } satisfies ViableWorkTally
  }

  return { defaultOf, e2eOf, testFromOf, recordedTestFromOf, phaseOf, tallyOf, recordedTallyOf }
}

/** The one verification reading. */
export const workVerificationHelper = createWorkVerificationHelper()
