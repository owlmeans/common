import type { StatusFlowSchema } from '@owlmeans/planning'

/** One lane of a board, as a flow yields it. */
export interface ViableWorkLaneView {
  /** The lane key — a `ViableWorkLane` for the work flow, the status key itself for a status with no lane of its own. */
  lane: string
  /** The flow's statuses drawn in this lane, in flow order. */
  statuses: string[]
  /** The tone of the lane's first status. */
  tone?: string
  /** Whether the lane holds the flow's initial status. */
  initial: boolean
}

/**
 * Which board lane a status is drawn in — one reading for the board, its column ids and every reader that
 * groups cards the way the board does.
 */
export interface WorkLaneHelper {
  /** The lane of a status (`VIABLE_WORK_LANE_OF`); a status with no lane of its own (another flow's) is its own lane. */
  laneOf: (status: string) => string
  /**
   * A flow's lanes in flow order: each lane appears where its first status stands, holding every status
   * drawn in it; its tone is that first status's tone, and `initial` marks the lane of the initial status.
   */
  lanesOf: (flow: StatusFlowSchema) => ViableWorkLaneView[]
}
