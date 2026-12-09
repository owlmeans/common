import type { Stack } from '../stack/types.js'
import { ProjectArea, NO_TENANCY } from './consts.js'
import type { ProjectTenancy } from './types.js'
import type { TenancyHelper } from './tenancy/types.js'

export const createTenancyHelper = (): TenancyHelper => {
  const tenancyOf = (stack?: Pick<Stack, 'experience'> | null): ProjectTenancy => {
    const tenancy = stack?.experience?.tenancy
    const operators = tenancy?.operators === true
    const users = tenancy?.users === true

    return operators || users ? Object.freeze({ operators, users }) : NO_TENANCY
  }

  const tenantedArea = (area: ProjectArea, tenancy: ProjectTenancy): boolean => {
    switch (area) {
      case ProjectArea.User: return tenancy.users === true
      case ProjectArea.Operator: return tenancy.operators === true
      default: return false
    }
  }

  const tenantedAreaOf: TenancyHelper['tenantedAreaOf'] = (area, tenancy) =>
    tenantedArea(area.kind, tenancy) && area.tenanted !== false

  const forArea: TenancyHelper['forArea'] = (tenancy, area) => {
    if (area == null || area.tenanted !== false || !tenantedArea(area.kind, tenancy)) return tenancy

    return area.kind === ProjectArea.User ? { ...tenancy, users: false } : { ...tenancy, operators: false }
  }

  return { tenancyOf, tenantedArea, tenantedAreaOf, forArea }
}

export const tenancyHelper = createTenancyHelper()

/** @deprecated compat:factory-refactor — use `tenancyHelper.tenancyOf(…)` */
export const tenancyOf = (stack?: Pick<Stack, 'experience'> | null): ProjectTenancy =>
  tenancyHelper.tenancyOf(stack)

/** @deprecated compat:factory-refactor — use `tenancyHelper.tenantedArea(…)` */
export const tenantedArea = (area: ProjectArea, tenancy: ProjectTenancy): boolean =>
  tenancyHelper.tenantedArea(area, tenancy)
