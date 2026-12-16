import { memoHelper } from '@owlmeans/context'
import { AUTH_IDENTITY_ACCOUNT, AUTH_IDENTITY_ORG_ENTITY } from './consts.js'
import type { IdentityAccountResource, OrgEntityResource } from './types.js'
import type { Context } from './types.local.js'
import type { IdentityHydration } from './hydration/types.js'

export const identityHydrationOf = memoHelper.oncePer((ctx: Context): IdentityHydration => ({
  accounts: async ids => {
    if (!ids.length) return new Map()
    const { items } = await ctx.resource<IdentityAccountResource>(AUTH_IDENTITY_ACCOUNT)
      .list({ id: [...new Set(ids)] }, { size: 0 })
    return new Map(items.map(row => [row.id, row]))
  },
  organizations: async ids => {
    if (!ids.length) return new Map()
    const { items } = await ctx.resource<OrgEntityResource>(AUTH_IDENTITY_ORG_ENTITY)
      .list({ id: [...new Set(ids)] }, { size: 0 })
    return new Map(items.map(row => [row.id!, row]))
  },
}))
