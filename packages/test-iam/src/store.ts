import type { Adapter, AdapterPayload } from 'oidc-provider'
import { GRANTABLE_MODELS } from './consts.local.js'
import type { IamMockStoreEntry, IamMockStoreState } from './types.js'
import type { IamMockStore } from './store/types.js'

/**
 * The provider's storage: one map per model, each entry with its own expiry. A record is read back
 * as a copy, so the provider never mutates what a snapshot will write.
 */
export const makeIamMockStore = (initial: IamMockStoreState = {}): IamMockStore => {
  const models = new Map<string, Map<string, IamMockStoreEntry>>()

  const live = (entry: IamMockStoreEntry | undefined, now = Date.now()): boolean =>
    entry != null && (entry.expiresAt == null || entry.expiresAt > now)

  const modelOf = (model: string): Map<string, IamMockStoreEntry> => {
    let entries = models.get(model)
    if (entries == null) {
      entries = new Map()
      models.set(model, entries)
    }

    return entries
  }

  const copy = <T>(value: T): T => structuredClone(value)

  Object.entries(initial).forEach(([model, entries]) => {
    const target = modelOf(model)
    Object.entries(entries).forEach(([id, entry]) => {
      if (live(entry)) target.set(id, copy(entry))
    })
  })

  const adapter = (model: string): Adapter => {
    const entries = modelOf(model)

    const read = (id: string): AdapterPayload | undefined => {
      const entry = entries.get(id)
      if (!live(entry)) {
        entries.delete(id)
        return undefined
      }

      return copy(entry!.payload) as AdapterPayload
    }

    const findBy = (field: string, value: string): AdapterPayload | undefined => {
      for (const [id, entry] of entries) {
        if (entry.payload[field] === value) return read(id)
      }

      return undefined
    }

    return {
      upsert: async (id, payload, expiresIn) => {
        entries.set(id, {
          payload: copy(payload) as Record<string, unknown>,
          ...(expiresIn != null && expiresIn > 0 ? { expiresAt: Date.now() + expiresIn * 1000 } : {}),
        })
      },

      find: async id => read(id),

      findByUid: async uid => findBy('uid', uid),

      findByUserCode: async userCode => findBy('userCode', userCode),

      consume: async id => {
        const entry = entries.get(id)
        if (entry != null) entry.payload.consumed = Math.floor(Date.now() / 1000)
      },

      destroy: async id => {
        entries.delete(id)
      },

      revokeByGrantId: async grantId => {
        GRANTABLE_MODELS.forEach(name => {
          const grantable = modelOf(name)
          for (const [id, entry] of grantable) {
            if (entry.payload.grantId === grantId) grantable.delete(id)
          }
        })
      },
    }
  }

  const snapshot = (): IamMockStoreState => {
    const now = Date.now()
    const state: IamMockStoreState = {}
    models.forEach((entries, model) => {
      const kept = [...entries].filter(([, entry]) => live(entry, now))
      if (kept.length > 0) state[model] = Object.fromEntries(kept.map(([id, entry]) => [id, copy(entry)]))
    })

    return state
  }

  return { adapter, snapshot }
}
