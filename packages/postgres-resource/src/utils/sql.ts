import { memoHelper } from '@owlmeans/context'
import type { ResourceRecord } from '@owlmeans/resource'

import { PostgresPlaceholderError } from '../errors.js'
import type { PostgresResource, TableSpec } from '../types.js'
import { pgNameHelper } from './name.js'
import { PLACEHOLDER } from './consts.local.js'
import type { PgPlaceholderHelper } from './sql/types.js'
import type { PlaceholderContext } from './types.js'

/**
 * Keyed per context, not globally: `{{alias}}` resolves through that context's resources, and a
 * layer switch rebuilds them against a different Postgres schema. The owning table is part of the
 * key too, but a service level query has no owning table — a global cache would hand the next
 * tenant the previous one's table names.
 *
 * Module level rather than inside the helper, so {@link resetPlaceholderCache} reaches the entries
 * of every context's helper at once.
 */
let caches: WeakMap<PlaceholderContext, Map<string, string>> = new WeakMap()

const cacheOf = (context: PlaceholderContext): Map<string, string> => {
  let cache = caches.get(context)
  if (cache == null) {
    cache = new Map()
    caches.set(context, cache)
  }

  return cache
}

/** Testing seam — a rebuilt context is a fresh key, but a reused one keeps its entries. */
export const resetPlaceholderCache = (): void => { caches = new WeakMap() }

export const makePgPlaceholderHelper = (context: PlaceholderContext): PgPlaceholderHelper => {
  const { quoteIdent } = pgNameHelper

  const specOf = (alias: string, self: TableSpec | null): TableSpec => {
    if (alias === '' || alias === 'self') {
      /**
       * Custom SQL run through the db service rather than through a resource has no owning
       * table, so `{{}}` has nothing to mean. Other resources are still addressable by alias.
       */
      if (self == null) {
        throw new PostgresPlaceholderError('no-self-scope')
      }

      return self
    }

    let resource: PostgresResource<ResourceRecord>
    try {
      resource = context.resource<PostgresResource<ResourceRecord>>(alias)
    } catch {
      throw new PostgresPlaceholderError(`unknown-resource:${alias}`)
    }
    const spec = resource.table
    if (spec == null || spec.qualified == null) {
      /** The target resource is registered but hasn't initialized — its table name isn't known yet. */
      throw new PostgresPlaceholderError(`uninitialized:${alias}`)
    }

    return spec
  }

  const refOf = (self: TableSpec | null, alias?: string): string => specOf(alias ?? '', self).qualified

  const resolvePlaceholders = (text: string, self: TableSpec | null): string => {
    if (!text.includes('{{')) {
      return text
    }
    const cache = cacheOf(context)
    const key = `${self?.qualified ?? '*'} ${text}`
    const cached = cache.get(key)
    if (cached != null) {
      return cached
    }

    const resolved = text.replace(PLACEHOLDER, (_, sigil: string, alias: string, property?: string) => {
      if (sigil === '$') {
        if (self == null) {
          throw new PostgresPlaceholderError('no-self-scope')
        }

        return quoteIdent(self.schema)
      }
      const spec = specOf(alias, self)
      if (property == null) {
        return sigil === '#' ? quoteIdent(spec.table) : spec.qualified
      }
      const column = spec.byProperty[property]
      if (column == null) {
        throw new PostgresPlaceholderError(`unknown-property:${alias === '' ? 'self' : alias}.${property}`)
      }

      /**
       * `#` is the bare form: with a property it is the bare quoted column, the one form Postgres
       * accepts as an `UPDATE … SET` target or an `INSERT` column list entry.
       */
      return sigil === '#'
        ? quoteIdent(column.column)
        : `${spec.qualified}.${quoteIdent(column.column)}`
    })

    cache.set(key, resolved)

    return resolved
  }

  return { refOf, resolvePlaceholders }
}

/** The placeholder resolver of one context — one per context. */
export const pgPlaceholdersOf = memoHelper.oncePer(makePgPlaceholderHelper)
