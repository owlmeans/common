import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { configureLog, logConfig } from '@owlmeans/log'
import { createTestDataKit } from '../src/data.js'
import { TestKitMisconfigured } from '../src/errors.js'

/**
 * `reset()` against the local test Postgres container. Env-gated: runs only when the viable checkout's
 * `tmp/e2e/host.env` exists and names `POSTGRES_URL` (its value is read, never printed).
 */

/** `tmp/e2e/host.env` of the nearest checkout above the working directory (logical or physical). */
const hostEnv = (): string | null => {
  for (const start of [process.env.PWD, process.cwd(), import.meta.dir]) {
    for (let dir = start != null ? resolve(start) : null; dir != null; dir = dirname(dir) === dir ? null : dirname(dir)) {
      const candidate = join(dir, 'tmp', 'e2e', 'host.env')
      if (existsSync(candidate)) return candidate
    }
  }

  return null
}

const postgresUrl = (): string | null => {
  const path = hostEnv()
  if (path == null) return null
  const line = readFileSync(path, 'utf8').split('\n').find(entry => entry.startsWith('POSTGRES_URL='))
  const value = line?.slice('POSTGRES_URL='.length).trim().replace(/^["']|["']$/g, '')
  if (value == null || value === '') return null
  try {
    // Only the loopback test container — never a database elsewhere.
    const parsed = new URL(value)

    return ['127.0.0.1', 'localhost'].includes(parsed.hostname) ? value : null
  } catch {
    return null
  }
}

const url = postgresUrl()

if (url == null) {
  describe('viable-test-kit — data reset', () => {
    test.skip('skipped: tmp/e2e/host.env with POSTGRES_URL is not present', () => {})
  })
} else {
  const schema = `test_kit_${Math.random().toString(36).slice(2, 10)}`
  const admin = createTestDataKit({ url, schema })
  let level: ReturnType<typeof logConfig>['level']

  beforeAll(async () => {
    level = logConfig().level
    configureLog({ level: 'silent' })
    // The schema is created through a kit whose search_path names it before it exists — harmless.
    await admin.query(`CREATE SCHEMA "${schema}"`)
    await admin.query(`CREATE TABLE "${schema}".task (id serial PRIMARY KEY, title text NOT NULL)`)
    await admin.query(`CREATE TABLE "${schema}".note (id serial PRIMARY KEY, task_id int REFERENCES "${schema}".task(id), body text)`)
    await admin.query(`CREATE TABLE "${schema}"._owlmeans_migrations (name text PRIMARY KEY)`)
    await admin.query(`CREATE TABLE "${schema}".country (code text PRIMARY KEY)`)
    // The running api's own sign-in state (the template's auth session registry and auth cache).
    await admin.query(`CREATE TABLE "${schema}".owl_auth_session (id text PRIMARY KEY)`)
    await admin.query(`CREATE TABLE "${schema}".owl_auth_cache (id text PRIMARY KEY)`)
  })
  afterAll(async () => {
    await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined)
    await admin.close()
    configureLog({ level })
  })

  describe('viable-test-kit — data reset', () => {
    test('empties the scratch schema, restarts identities, keeps the ledger, the auth tables and `keep`, then re-seeds', async () => {
      await admin.query("INSERT INTO task (title) VALUES ('a'), ('b')")
      await admin.query("INSERT INTO note (task_id, body) VALUES (1, 'n')")
      await admin.query("INSERT INTO _owlmeans_migrations (name) VALUES ('0001-init')")
      await admin.query("INSERT INTO country (code) VALUES ('NL')")
      await admin.query("INSERT INTO owl_auth_session (id) VALUES ('session-1')")
      await admin.query("INSERT INTO owl_auth_cache (id) VALUES ('cache-1')")

      const data = createTestDataKit({ url, schema, keep: ['country'] })
      data.seed(async ({ query, schema: seeded }) => {
        expect(seeded).toBe(schema)
        await query('INSERT INTO task (title) VALUES ($1)', ['seeded'])
      })
      try {
        const result = await data.reset()

        expect(result.schema).toBe(schema)
        expect(result.truncated.sort()).toEqual(['note', 'task'])
        expect(result.seeded).toBe(1)
        expect((await data.query('SELECT id, title FROM task')).rows).toEqual([{ id: 1, title: 'seeded' }])
        expect((await data.query('SELECT count(*)::int AS n FROM note')).rows).toEqual([{ n: 0 }])
        expect((await data.query('SELECT name FROM _owlmeans_migrations')).rows).toEqual([{ name: '0001-init' }])
        expect((await data.query('SELECT code FROM country')).rows).toEqual([{ code: 'NL' }])
        // A signed-in page keeps its session across a reset under a live stack.
        expect((await data.query('SELECT id FROM owl_auth_session')).rows).toEqual([{ id: 'session-1' }])
        expect((await data.query('SELECT id FROM owl_auth_cache')).rows).toEqual([{ id: 'cache-1' }])
        expect((await data.tables()).sort()).toEqual(['_owlmeans_migrations', 'country', 'note', 'owl_auth_cache', 'owl_auth_session', 'task'])
      } finally {
        await data.close()
      }
    })

    test('refuses a schema that is not a scratch schema', async () => {
      const data = createTestDataKit({ url, schema: 'app' })
      await expect(data.reset()).rejects.toBeInstanceOf(TestKitMisconfigured)
      await data.close()
    })
  })
}
