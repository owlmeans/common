import type { IdentityAccount, OrgEntity } from '../types.js'

export interface IdentityHydration {
  accounts: (ids: string[]) => Promise<Map<string, IdentityAccount>>
  organizations: (ids: string[]) => Promise<Map<string, OrgEntity>>
}
