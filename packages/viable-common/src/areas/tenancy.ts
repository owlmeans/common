import type { Stack } from '../stack/types.js'
import { ProjectArea, NO_TENANCY, TENANCY_AREA_KINDS } from './consts.js'
import type { ProjectTenancy } from './types.js'
import type { TenancyHelper } from './tenancy/types.js'

export const createTenancyHelper = (): TenancyHelper => {
  const FLAGS = Object.keys(TENANCY_AREA_KINDS) as (keyof ProjectTenancy)[]

  const tenancyOf = (stack?: Pick<Stack, 'experience'> | null): ProjectTenancy => {
    const tenancy = stack?.experience?.tenancy
    const operators = tenancy?.operators === true
    const users = tenancy?.users === true

    return operators || users ? Object.freeze({ operators, users }) : NO_TENANCY
  }

  const flagOf: TenancyHelper['flagOf'] = kind => FLAGS.find(flag => TENANCY_AREA_KINDS[flag] === kind) ?? null

  const tenantedArea = (area: ProjectArea, tenancy: ProjectTenancy): boolean => {
    const flag = flagOf(area)

    return flag != null && tenancy[flag] === true
  }

  const tenantedAreaOf: TenancyHelper['tenantedAreaOf'] = (area, tenancy) =>
    tenantedArea(area.kind, tenancy) && area.tenanted !== false

  const forAreas: TenancyHelper['forAreas'] = (tenancy, areas) => {
    const off = FLAGS.filter(flag => {
      if (tenancy[flag] !== true) return false
      const own = (areas ?? []).filter(area => area.kind === TENANCY_AREA_KINDS[flag])

      return own.length > 0 && !own.some(area => tenantedAreaOf(area, tenancy))
    })
    if (off.length === 0) return tenancy

    return { ...tenancy, ...Object.fromEntries(off.map(flag => [flag, false])) }
  }

  const forArea: TenancyHelper['forArea'] = (tenancy, area) => forAreas(tenancy, area != null ? [area] : [])

  return { tenancyOf, flagOf, tenantedArea, tenantedAreaOf, forArea, forAreas }
}

export const tenancyHelper = createTenancyHelper()

/** @deprecated compat:factory-refactor — use `tenancyHelper.tenancyOf(…)` */
export const tenancyOf = (stack?: Pick<Stack, 'experience'> | null): ProjectTenancy =>
  tenancyHelper.tenancyOf(stack)

/** @deprecated compat:factory-refactor — use `tenancyHelper.tenantedArea(…)` */
export const tenantedArea = (area: ProjectArea, tenancy: ProjectTenancy): boolean =>
  tenancyHelper.tenantedArea(area, tenancy)
