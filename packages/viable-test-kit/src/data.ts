import pg from 'pg'
import type { Pool, PoolClient } from 'pg'
import { logger } from '@owlmeans/log'
import { TestEnv } from '@owlmeans/viable-common'
import {
  TEST_AUTH_TABLES, TEST_DATA_POOL_SIZE, TEST_DATABASE_URL_ENV, TEST_MIGRATIONS_TABLE, TEST_SCHEMA_PREFIX,
} from './data/consts.js'
import type { TestDataKit, TestDataOptions, TestQueryResult, TestSeedHook } from './data/types.js'
import { TestKitMisconfigured } from './errors.js'

const log = logger('viable-test-kit:data')

export const createTestDataKit = (opts: TestDataOptions = {}): TestDataKit => {
  const hooks: TestSeedHook[] = [...(opts.seed ?? [])]
  let pool: Pool | null = null

  const ident = (name: string): string => `"${name.replace(/"/g, '""')}"`

  const schemaOf = (): string => {
    const schema = opts.schema ?? process.env[TestEnv.DbSchema]?.trim()
    if (schema == null || schema === '') throw new TestKitMisconfigured(`${TestEnv.DbSchema} is not set`)
    if (!schema.startsWith(TEST_SCHEMA_PREFIX)) {
      throw new TestKitMisconfigured(`refusing to reset schema "${schema}": a scratch schema starts with "${TEST_SCHEMA_PREFIX}"`)
    }

    return schema
  }

  const poolOf = (): Pool => {
    if (pool != null) return pool
    const url = opts.url ?? process.env[TEST_DATABASE_URL_ENV]?.trim()
    if (url == null || url === '') throw new TestKitMisconfigured(`${TEST_DATABASE_URL_ENV} is not set`)
    pool = new pg.Pool({ connectionString: url, max: TEST_DATA_POOL_SIZE })
    pool.on('error', error => { log.warn('An idle test database connection failed', error) })

    return pool
  }

  const inSchema = async <T>(work: (client: PoolClient, schema: string) => Promise<T>): Promise<T> => {
    const schema = schemaOf()
    const client = await poolOf().connect()
    try {
      await client.query(`SET search_path TO ${ident(schema)}, public`)

      return await work(client, schema)
    } finally {
      await client.query('RESET search_path').catch(() => undefined)
      client.release()
    }
  }

  const run = async (client: PoolClient, sql: string, params?: readonly unknown[]): Promise<TestQueryResult> => {
    const result = await client.query(sql, params != null ? [...params] : undefined)

    return { rows: result.rows as Record<string, unknown>[], rowCount: result.rowCount ?? 0 }
  }

  const tables: TestDataKit['tables'] = async () => {
    const schema = schemaOf()
    const result = await poolOf().query<{ tablename: string }>(
      'SELECT tablename FROM pg_tables WHERE schemaname = $1 ORDER BY tablename', [schema],
    )

    return result.rows.map(row => row.tablename)
  }

  const reset: TestDataKit['reset'] = async () => {
    const kept = new Set([TEST_MIGRATIONS_TABLE, ...TEST_AUTH_TABLES, ...(opts.keep ?? [])])
    const emptied = (await tables()).filter(table => !kept.has(table))

    return await inSchema(async (client, schema) => {
      if (emptied.length > 0) {
        await client.query(`TRUNCATE TABLE ${emptied.map(table => `${ident(schema)}.${ident(table)}`).join(', ')} RESTART IDENTITY CASCADE`)
      }
      for (const hook of hooks) {
        await hook({ schema, query: async (sql, params) => await run(client, sql, params) })
      }

      return { schema, truncated: emptied, seeded: hooks.length }
    })
  }

  const query: TestDataKit['query'] = async (sql, params) =>
    await inSchema(async client => await run(client, sql, params))

  const close: TestDataKit['close'] = async () => {
    const open = pool
    pool = null
    await open?.end()
  }

  return { seed: hook => { hooks.push(hook) }, reset, tables, query, close }
}
