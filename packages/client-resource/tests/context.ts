import { AppType, createService, makeBasicContext } from '@owlmeans/context'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import type { ResourceRecord } from '@owlmeans/resource'
import { DEFAULT_DB_ALIAS } from '../src/consts.js'
import { appendClientResource } from '../src/resource.js'
import type { ClientDb, ClientDbService, ClientResource } from '../src/types.js'
import type { Config, Context } from '../src/types.local.js'

/**
 * The package's own storage seam, `ClientDbService`, kept in memory — the contract `web-db` keeps in
 * IndexedDB: one key-value store per schema, a miss answered `undefined`.
 */
export const makeMemoryDbService = (): ClientDbService => {
  const stores = new Map<string, ClientDb>()
  const service = createService<ClientDbService>(DEFAULT_DB_ALIAS, {
    initialize: async alias => {
      const name = alias ?? DEFAULT_DB_ALIAS
      const known = stores.get(name)
      if (known != null) return known
      const values = new Map<string, unknown>()
      const db: ClientDb = {
        get: async <T>(id: string) => values.get(id) as T | undefined,
        set: async <T>(id: string, value: T) => { values.set(id, structuredClone(value)) },
        has: async id => values.has(id),
        del: async id => values.delete(id),
      }
      stores.set(name, db)

      return db
    },
    erase: async () => { stores.clear() },
  }, service => async () => { service.initialized = true })

  return service
}

/** A context with one client resource over the memory store, initialized — the resource a screen reaches. */
export const makeTestResource = async <R extends ResourceRecord = ResourceRecord>(
  alias: string = 'client-resource-tests'
): Promise<ClientResource<R>> => {
  const cfg: BasicConfig = { ready: false, service: 'client-resource-tests', type: AppType.Frontend, services: {} }
  const context = makeBasicContext(cfg) as BasicContext<BasicConfig>
  context.registerService(makeMemoryDbService())
  appendClientResource<Config, Context>(context as unknown as Context, alias)
  context.configure()
  await context.init()

  return context.resource<ClientResource<R>>(alias)
}
