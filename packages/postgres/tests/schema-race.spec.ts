import { afterAll, describe, expect, test } from 'bun:test'
import { randomNamespace } from '@owlmeans/test-integration'
import { Pool } from 'pg'

import { makePgConnectionHelper } from '@owlmeans/postgres'
import { gate } from './context.js'

/**
 * The service's own schema at boot: an api and a worker connecting to a fresh schema at once both run
 * `CREATE SCHEMA IF NOT EXISTS`, and the loser's insert fails on `pg_namespace_nspname_index` although the
 * schema now exists. The connection helper takes that as success, so the second process boots.
 *
 * Deterministic against the real server: the first creator holds the schema in an open transaction, the
 * helper's statement blocks on that uncommitted catalog row, and the first commits once it is seen waiting.
 */
const live = gate.skip ? test.skip : test

const pools: Pool[] = []
const schemas: string[] = []
const poolOf = (max: number): Pool => {
  const pool = new Pool({ connectionString: gate.env.POSTGRES_URL, max })
  pools.push(pool)

  return pool
}
let observer: Pool | null = null
const observe = (): Pool => observer ??= poolOf(2)

afterAll(async () => {
  if (observer != null) {
    for (const schema of schemas) {
      await observer.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined)
    }
  }
  while (pools.length > 0) {
    await pools.pop()?.end().catch(() => undefined)
  }
})

const fresh = (label: string): string => {
  const schema = randomNamespace(`${process.env.POSTGRES_TEST_DB_PREFIX ?? 'omt'}_${label}`)
  schemas.push(schema)

  return schema
}

const exists = async (schema: string): Promise<boolean> =>
  (await observe().query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [schema])).rows.length === 1

describe('@owlmeans/postgres — two processes creating the service schema at first boot', () => {
  if (gate.skip) {
    test.skip(gate.reason ?? 'postgres gate closed', () => {})
  }

  live('the loser of the race takes the existing schema as success', async () => {
    const schema = fresh('schema_race')
    // One connection, so its backend is the one the helper's statement runs on.
    const racer = poolOf(1)
    const { rows } = await racer.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')
    const holder = await observe().connect()
    try {
      await holder.query('BEGIN')
      await holder.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`)
      const outcome = makePgConnectionHelper(racer).ensureSchema(schema).then(() => null, (error: unknown) => error)
      let waiting = false
      for (let attempt = 0; attempt < 400 && !waiting; attempt += 1) {
        // A third connection: a backend's status is snapshotted once per transaction.
        const { rows: activity } = await observe().query<{ wait: string | null }>(
          'SELECT wait_event_type AS wait FROM pg_stat_activity WHERE pid = $1', [rows[0]!.pid]
        )
        waiting = activity[0]?.wait === 'Lock'
        if (!waiting) await new Promise(resolve => setTimeout(resolve, 25))
      }
      expect(waiting).toBe(true)
      await holder.query('COMMIT')

      expect(await outcome).toBeNull()
    } finally {
      await holder.query('ROLLBACK').catch(() => undefined)
      holder.release()
    }
    expect(await exists(schema)).toBe(true)
  })

  live('helpers on separate pools started together all succeed', async () => {
    const schema = fresh('schema_burst')
    await Promise.all(Array.from({ length: 6 }, async () => await makePgConnectionHelper(poolOf(1)).ensureSchema(schema)))

    expect(await exists(schema)).toBe(true)
  })
})
