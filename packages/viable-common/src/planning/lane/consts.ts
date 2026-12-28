import { ViableWorkcardStatus } from '../consts.js'

/**
 * The board's lanes over the work flow — one per status, except `design-failed`, which a board draws in the
 * In design lane (the design stage's own failure, its warning on the tile), and `fixing-gaps`, which it draws in
 * the In progress lane (an agent builds the card, whatever set it going). A card is in the Testing lane ONLY while
 * an agent tests it: a built card waiting for its tests stands in Developed. A lane key is a wire value the
 * board's `card-column-<lane>` test ids and i18n keys read: never renamed.
 */
export enum ViableWorkLane {
  Planned = 'planned',
  InDesign = 'in-design',
  Designed = 'designed',
  /** An agent builds the card: `in-progress` (its development) and `fixing-gaps` (a Fix gaps run). */
  InProgress = 'in-progress',
  /** "Waiting for tests": `developed` — built, no agent works on it. */
  Developed = 'developed',
  /** A test run works on the card: `in-testing`, and nothing else. */
  Testing = 'testing',
  Completed = 'completed',
  /** Cards with open gaps (`gaps`). */
  Gaps = 'gaps',
  Failed = 'failed',
}

/**
 * The lane every work status is drawn in. Exhaustive over {@link ViableWorkcardStatus}, so a status added to
 * the flow does not compile until it is given a lane.
 */
export const VIABLE_WORK_LANE_OF: Readonly<Record<ViableWorkcardStatus, ViableWorkLane>> = Object.freeze({
  [ViableWorkcardStatus.Planned]: ViableWorkLane.Planned,
  [ViableWorkcardStatus.InDesign]: ViableWorkLane.InDesign,
  [ViableWorkcardStatus.DesignFailed]: ViableWorkLane.InDesign,
  [ViableWorkcardStatus.Designed]: ViableWorkLane.Designed,
  [ViableWorkcardStatus.InProgress]: ViableWorkLane.InProgress,
  [ViableWorkcardStatus.FixingGaps]: ViableWorkLane.InProgress,
  [ViableWorkcardStatus.Developed]: ViableWorkLane.Developed,
  [ViableWorkcardStatus.InTesting]: ViableWorkLane.Testing,
  [ViableWorkcardStatus.Completed]: ViableWorkLane.Completed,
  [ViableWorkcardStatus.Gaps]: ViableWorkLane.Gaps,
  [ViableWorkcardStatus.Failed]: ViableWorkLane.Failed,
})

/** The work flow's lanes in board order. */
export const VIABLE_WORK_LANES: readonly ViableWorkLane[] = Object.freeze([
  ViableWorkLane.Planned, ViableWorkLane.InDesign, ViableWorkLane.Designed, ViableWorkLane.InProgress,
  ViableWorkLane.Developed, ViableWorkLane.Testing, ViableWorkLane.Completed, ViableWorkLane.Gaps, ViableWorkLane.Failed,
])
