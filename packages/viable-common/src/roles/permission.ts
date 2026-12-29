import { ProjectArea } from '../areas/index.js'
import { PermissionClass } from './consts.js'
import type { PermissionFitHelper } from './permission/types.js'

export const createPermissionFitHelper = (): PermissionFitHelper => ({
  fit: ({ defaultClass, tenanted }, tenancy) => {
    const area = tenancy?.users === true ? ProjectArea.User : tenancy?.operators === true ? ProjectArea.Operator : null
    const ofOrganization = tenanted === true || defaultClass === PermissionClass.Owner || defaultClass === PermissionClass.Member
    const bound = ofOrganization ? area : null
    if (bound != null) return { bound, defaultClass: defaultClass === PermissionClass.User ? PermissionClass.Member : defaultClass }

    return { bound, defaultClass: defaultClass === PermissionClass.User ? defaultClass : PermissionClass.None }
  },
})

export const permissionFitHelper = createPermissionFitHelper()
