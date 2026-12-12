import type { WorkcardActionMethod, WorkcardDesignAction, WorkcardDesignApi } from '../types.js'

/**
 * An endpoint group's ACTIONS, read total over a group designed before they existed — the one reading
 * of "action-only" for the design, domain, api and binding steps alike.
 */
export interface WorkcardActionHelper {
  /** The group's actions; none for a group without the marker (every CRUDL group, every older design). */
  actionsOf: (group: Pick<WorkcardDesignApi, 'actions'>) => WorkcardDesignAction[]
  /**
   * Whether the group is ACTION-ONLY: at least one action and no CRUDL operation — no resource, no
   * persisted type, no CRUDL endpoint. Absent `operations` beside actions read as none (a group that
   * never carried actions keeps its legacy reading); a group with both serves both.
   */
  isActionOnly: (group: Pick<WorkcardDesignApi, 'actions' | 'operations'>) => boolean
  /** The method an action is called with: its own, else `POST` (`WORKCARD_ACTION_DEFAULT_METHOD`). */
  methodOf: (action: Pick<WorkcardDesignAction, 'method'>) => WorkcardActionMethod
}
