import type { StatusFlowSchema } from '@owlmeans/planning'
import { VIABLE_WORK_LANE_OF } from './lane/consts.js'
import type { ViableWorkLaneView, WorkLaneHelper } from './lane/types.js'

export const createWorkLaneHelper = (): WorkLaneHelper => {
  const lanes: Readonly<Record<string, string>> = VIABLE_WORK_LANE_OF

  const laneOf: WorkLaneHelper['laneOf'] = status => Object.hasOwn(lanes, status) ? lanes[status]! : status

  const lanesOf: WorkLaneHelper['lanesOf'] = (flow: StatusFlowSchema) => {
    const found = new Map<string, ViableWorkLaneView>()
    for (const status of flow.statuses) {
      const lane = laneOf(status.key)
      const view = found.get(lane)
      if (view == null) {
        found.set(lane, {
          lane, statuses: [status.key], ...(status.tone != null ? { tone: status.tone } : {}), initial: status.initial === true,
        })
        continue
      }
      view.statuses.push(status.key)
      if (status.initial === true) view.initial = true
    }

    return [...found.values()]
  }

  return { laneOf, lanesOf }
}

/** The board's one lane reading. */
export const workLaneHelper = createWorkLaneHelper()
