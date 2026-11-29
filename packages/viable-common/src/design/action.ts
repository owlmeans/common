import { WORKCARD_ACTION_DEFAULT_METHOD } from './consts.js'
import type { WorkcardActionHelper } from './action/types.js'

export const createWorkcardActionHelper = (): WorkcardActionHelper => {
  const actionsOf: WorkcardActionHelper['actionsOf'] = group => group.actions ?? []

  const isActionOnly: WorkcardActionHelper['isActionOnly'] = group =>
    actionsOf(group).length > 0 && (group.operations ?? []).length === 0

  const methodOf: WorkcardActionHelper['methodOf'] = action => action.method ?? WORKCARD_ACTION_DEFAULT_METHOD

  return { actionsOf, isActionOnly, methodOf }
}

/** The one reader of an endpoint group's actions. */
export const workcardActionHelper = createWorkcardActionHelper()
