import { afterAll, describe, expect, test } from 'bun:test'
import { RecordExists } from '@owlmeans/resource'
import { gateHelper, randomNamespace } from '@owlmeans/test-integration'
import { Pool } from 'pg'
import type { PoolClient } from 'pg'

import { makePgSyncHelper, PG_NAMESPACE_NAME_INDEX, PgErrorCode, pgErrorHelper, PostgresError } from '@owlmeans/postgres-resource'

/**
 * Two processes booting on a fresh schema (an api and a worker) both run `CREATE SCHEMA IF NOT EXISTS`: the
 * loser passed the existence check before the winner committed, and its insert fails on
 * `pg_namespace_nspname_index` (23505) — or reports 42P06 — although the schema now exists. `ensureSchema`
 * takes that as the statement's success; any other failure still throws.
 *
 * The race is made deterministic against the real server: the first creator creates the schema inside a
 * transaction and holds it uncommitted, the second blocks on that uncommitted catalog row, and the first
 * commits only once the second is seen waiting.
 */
const gate = gateHelper.postgresGate()
const live = gate.skip ? test.skip : test

const schemas: string[] = []
let shared: Pool | null = null
const poolOf = (): Pool => shared ??= new Pool({ connectionString: gate.env.POSTGRES_URL, max: 8 })

afterAll(async () => {
  if (shared == null) return
  for (const schema of schemas) {
    await shared.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined)
  }
  await shared.end().catch(() => undefined)
})

/** Polled from a third connection: a backend's status is snapshotted once per transaction. */
const waitBlocked = async (pid: number): Promise<void> => {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const { rows } = await poolOf().query<{ wait: string | null }>(
      'SELECT wait_event_type AS wait FROM pg_stat_activity WHERE pid = $1', [pid]
    )
    if (rows[0]?.wait === 'Lock') return
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw new Error('the second creator never waited on the first')
}

/** The second creator's outcome (`null` on success) after the first committed the same fresh schema. */
const race = async (create: (client: PoolClient, schema: string) => Promise<unknown>): Promise<{ schema: string, failure: unknown }> => {
  const schema = randomNamespace(`${process.env.POSTGRES_TEST_DB_PREFIX ?? 'omt'}_schema_race`)
  schemas.push(schema)
  const holder = await poolOf().connect()
  const racer = await poolOf().connect()
  try {
    const { rows } = await racer.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')
    await holder.query('BEGIN')
    await holder.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`)
    const outcome = create(racer, schema).then(() => null, (error: unknown) => error)
    await waitBlocked(rows[0]!.pid)
    await holder.query('COMMIT')

    return { schema, failure: await outcome }
  } finally {
    await holder.query('ROLLBACK').catch(() => undefined)
    holder.release()
    racer.release()
  }
}

const exists = async (schema: string): Promise<boolean> =>
  (await poolOf().query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [schema])).rows.length === 1

describe('@owlmeans/postgres-resource — two creators of one fresh schema', () => {
  if (gate.skip) {
    test.skip(gate.reason ?? 'postgres gate closed', () => {})
  }

  live('the race is real: the bare statement loses with a duplicate-schema error', async () => {
    const { failure } = await race(async (client, schema) => await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`))

    expect(failure).not.toBeNull()
    expect([PgErrorCode.UniqueViolation, PgErrorCode.DuplicateSchema] as string[]).toContain((failure as { code?: string }).code!)
    expect(pgErrorHelper.isDuplicateSchema(failure)).toBe(true)
  })

  live('ensureSchema takes losing the race as success, and the schema is there', async () => {
    const { schema, failure } = await race(async (client, name) => await makePgSyncHelper(client).ensureSchema(name))

    expect(failure).toBeNull()
    expect(await exists(schema)).toBe(true)
  })

  live('creators started together on a fresh schema all succeed', async () => {
    const schema = randomNamespace(`${process.env.POSTGRES_TEST_DB_PREFIX ?? 'omt'}_schema_burst`)
    schemas.push(schema)
    const clients = await Promise.all(Array.from({ length: 6 }, async () => await poolOf().connect()))
    try {
      await Promise.all(clients.map(async client => await makePgSyncHelper(client).ensureSchema(schema)))
    } finally {
      clients.forEach(client => client.release())
    }

    expect(await exists(schema)).toBe(true)
  })
})

describe('@owlmeans/postgres-resource — only a duplicate schema is forgiven', () => {
  const refusing = (error: Record<string, unknown>): PoolClient => ({
    query: async () => { throw Object.assign(new Error('refused'), error) },
  } as unknown as PoolClient)

  test('42P06, and 23505 on the namespace index, are success', async () => {
    await makePgSyncHelper(refusing({ code: PgErrorCode.DuplicateSchema })).ensureSchema('app')
    await makePgSyncHelper(refusing({ code: PgErrorCode.UniqueViolation, constraint: PG_NAMESPACE_NAME_INDEX })).ensureSchema('app')
    // Through a wrapper too: classification reads the driver error on `cause`.
    const wrapped = Object.assign(new Error('Failed query'), { cause: Object.assign(new Error('dup'), { code: PgErrorCode.DuplicateSchema }) })
    expect(pgErrorHelper.isDuplicateSchema(wrapped)).toBe(true)
  })

  test('a unique violation on another index, and any other failure, still throw', async () => {
    const other = await makePgSyncHelper(refusing({ code: PgErrorCode.UniqueViolation, constraint: 'users_email_key' }))
      .ensureSchema('app').catch(error => error)
    expect(other).toBeInstanceOf(RecordExists)
    const denied = await makePgSyncHelper(refusing({ code: '42501', message: 'permission denied for database' }))
      .ensureSchema('app').catch(error => error)
    expect(denied).toBeInstanceOf(PostgresError)
    expect(pgErrorHelper.isDuplicateSchema(new Error('no code'))).toBe(false)
  })
})
