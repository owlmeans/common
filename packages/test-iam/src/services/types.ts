import type { ApiServer } from '@owlmeans/server-api'
import type { IamMockDirectory } from '../directory/types.js'
import type { IamMockEventLog } from '../events/types.js'
import type { IamMockStore } from '../store/types.js'
import type { IamMockSubjects } from '../subjects/types.js'

/** What the mock's services work over. */
export interface IamMockServiceDeps {
  directory: IamMockDirectory
  subjects: IamMockSubjects
  events: IamMockEventLog
  /** The provider's issuer. */
  issuer: string
}

/** What the provider's storage works over. */
export interface IamMockAdapterDeps {
  directory: IamMockDirectory
  store: IamMockStore
  /** The constant sector every client's pairwise subject is computed in. */
  sector: string
}

/** The mock's HTTP server: the `ApiServer` the provider mounts on, bound to the loopback interface. */
export interface IamMockHttp extends ApiServer {
  /** Stop accepting connections and close the open ones. */
  close: () => Promise<void>
}
