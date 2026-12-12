import { ViableWorkcardStatus } from '../consts.js'
import type { ViableWorkStatusTraits } from './types.local.js'

const traits = (patch: Partial<ViableWorkStatusTraits>): ViableWorkStatusTraits => Object.freeze({
  running: false, designStage: false, failed: false, deletable: false, retypable: false, selectable: false,
  textEditable: false, ...patch,
})

/** A card a person may still shape: delete, select and edit. */
const open = { deletable: true, selectable: true, textEditable: true }

/**
 * What each work status admits. Exhaustive over {@link ViableWorkcardStatus}, so a status added to the flow
 * does not compile until each action has decided about it.
 */
export const VIABLE_WORK_STATUS_TRAITS: Readonly<Record<ViableWorkcardStatus, ViableWorkStatusTraits>> = Object.freeze({
  [ViableWorkcardStatus.Planned]: traits({ ...open, retypable: true }),
  [ViableWorkcardStatus.InDesign]: traits({ running: true, designStage: true }),
  [ViableWorkcardStatus.DesignFailed]: traits({ ...open, designStage: true, failed: true, retypable: true }),
  // A designed card keeps its design: never retyped (the design is the type's), still deleted, selected and edited.
  [ViableWorkcardStatus.Designed]: traits({ ...open, designStage: true }),
  [ViableWorkcardStatus.InProgress]: traits({ running: true }),
  [ViableWorkcardStatus.Completed]: traits({}),
  [ViableWorkcardStatus.Failed]: traits({ ...open, failed: true, retypable: true }),
})
