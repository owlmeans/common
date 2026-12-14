import type { Adapter } from 'oidc-provider'
import type { IamMockStoreState } from '../types.js'

/** The provider's records in memory, snapshot-able for a later instance. */
export interface IamMockStore {
  /** The provider adapter of one model (`Session`, `AccessToken`, `Grant`, `Interaction` …). */
  adapter: (model: string) => Adapter
  /** Every unexpired record. */
  snapshot: () => IamMockStoreState
}
