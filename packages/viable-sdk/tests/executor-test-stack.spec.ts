import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  CheckJobKind, SlotCommandType, SlotShellCommand, TestLevel, targetPortsHelper,
  type CheckJobAnswer, type TestStackAnswer,
} from '@owlmeans/viable-common'
import {
  TEST_STACK_MARKER, TestStackError, integrityHelper, makeLocalSlotExecutor, spawnHelper,
  type LocalSlotExecutor, type LocalTestOptions,
} from '../src/executor/index.js'
import { makeSplitTreeFixture } from './split-tree-fixture.js'

/**
 * The local test stack on a tiny target: the regular Build (a fake `tsc` for the libraries, each
 * package's own `rollup.build.mjs` writing a tiny Bun server or page), every api and the worker started
 * on the run's test ports with the hermetic environment, the browser bundle rebuilt for the stack's web
 * port while the preview's is put back, one web server proxying by mount, a check job reaching the stack,
 * and `down` freeing every port. No Postgres, no network beyond loopback; the offset keeps the ports in
 * a block of their own.
 */
const { oneAppTree, splitTree, materialize, cleanup } = makeSplitTreeFixture('sdk-stack-spec', 'viable-sdk-stack-')

const OFFSET = targetPortsHelper.blockOffset(20)
const PLAN = targetPortsHelper.plan(OFFSET)
const WEB = PLAN.test.web.base

/** The api (and worker) bundle: health on its own base (or `/healtz`), and `/env` saying what it was started with. */
const SERVER = `
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const port = Number(process.env.BACKEND_PORT)
const base = process.env.BACKEND_BASE_URL ?? 'api'
const names = ['DATABASE_SCHEMA', 'VALKEY_PREFIX', 'HTTP_ERROR_EXPOSURE', 'APP_UNSECURE', 'TMPDIR', 'VIABLE_MODEL_URL', 'VIABLE_MODEL_KEY', 'VIABLE_TEST_STACK', 'FRONTEND_PORT', 'WORKER_PORT', 'OPENAI_API_KEY', 'LLM_PROXY_SECRET', 'DEV_REGISTRY_PASSWORD', 'HOST_ONLY_FLAG']
Bun.serve({ port, hostname: '127.0.0.1', fetch(request) {
  const at = new URL(request.url).pathname
  if (at === '/' + base + '/healtz' || at === '/healtz') {
    return Response.json({ phase: 'ready', bootId: process.env.BACKEND_BOOT_ID, db: { ok: true } })
  }
  if (at === '/' + base + '/env') {
    return Response.json({ port, ...Object.fromEntries(names.map(name => [name, process.env[name] ?? null])), ticket: existsSync(join(tmpdir(), 'viable-probe.json')) })
  }
  return new Response('not here', { status: 404 })
} })
`

const writer = (file: string, content: string): string => `
import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
writeFileSync(${JSON.stringify(file)}, ${content})
`

const stackTree = async (api = SERVER): Promise<string> => {
  const root = await materialize({
    ...oneAppTree(),
    'sources/api/rollup.build.mjs': writer('dist/index.js', JSON.stringify(api)),
    'sources/worker/rollup.build.mjs': writer('dist/index.js', JSON.stringify(SERVER)),
    // The page bakes the backend port it was built with, exactly like the template's bundle.
    'sources/web/rollup.build.mjs': writer('dist/index.html', '`<html>port=${process.env.BACKEND_PORT}</html>`'),
    'tests/preload.ts': 'export {}\n',
    'tests/integration/stack.test.ts': `
import { expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
test('reaches the stack it was given', async () => {
  const apps = JSON.parse(process.env.VIABLE_TEST_APPS!)
  expect(process.env.VIABLE_TEST_DB_SCHEMA).toBe('test_integration')
  expect(existsSync(process.env.VIABLE_TEST_PROBE_TICKET!)).toBe(true)
  const seen = await (await fetch(apps[0].apiUrl + '/env')).json()
  expect(seen.DATABASE_SCHEMA).toBe(process.env.VIABLE_TEST_DB_SCHEMA)
  expect(seen.VIABLE_MODEL_URL).toBe(process.env.VIABLE_MODEL_URL)
  // The stack marker, and the broker under the stack's own key prefix — where its worker consumes.
  expect(process.env.VIABLE_TEST_STACK).toBe('1')
  expect(seen.VIABLE_TEST_STACK).toBe('1')
  expect(process.env.VALKEY_PREFIX).toBe(seen.VALKEY_PREFIX)
  expect(process.env.VALKEY_URL).toBe('redis://127.0.0.1:6999/0')
})
`,
  })
  await writeFile(path.join(root, '.env'), 'DATABASE_URL=postgres://stack:spec@127.0.0.1:5999/stack\nVALKEY_URL=redis://127.0.0.1:6999/0\nOPENAI_API_KEY=owner-key\n')
  await mkdir(path.join(root, 'node_modules', '.bin'), { recursive: true })
  await writeFile(path.join(root, 'node_modules', '.bin', 'tsc'), '#!/bin/sh\nexit 0\n')
  await chmod(path.join(root, 'node_modules', '.bin', 'tsc'), 0o755)

  return root
}

/** A tree split into main + admin + backoffice: every api a server, every web a page naming its app and port. */
const splitStackTree = async (): Promise<string> => {
  const files = { ...splitTree() }
  for (const api of ['api', 'admin-api', 'backoffice-api', 'worker']) {
    files[`sources/${api}/rollup.build.mjs`] = writer('dist/index.js', JSON.stringify(SERVER))
  }
  for (const [web, app] of [['web', 'main'], ['admin-web', 'admin'], ['backoffice-web', 'backoffice']]) {
    files[`sources/${web}/rollup.build.mjs`] = writer('dist/index.html', `\`<html>${app} port=\${process.env.BACKEND_PORT}</html>\``)
  }
  const root = await materialize(files)
  await writeFile(path.join(root, '.env'), 'DATABASE_URL=postgres://stack:spec@127.0.0.1:5999/stack\n')
  await mkdir(path.join(root, 'node_modules', '.bin'), { recursive: true })
  await writeFile(path.join(root, 'node_modules', '.bin', 'tsc'), '#!/bin/sh\nexit 0\n')
  await chmod(path.join(root, 'node_modules', '.bin', 'tsc'), 0o755)

  return root
}

const executorOf = (root: string, tests: LocalTestOptions = {}): LocalSlotExecutor =>
  makeLocalSlotExecutor(root, { ports: OFFSET, tests: { preload: () => './tests/preload.ts', readyWindowMs: 30_000, ...tests } })

const command = async <T>(executor: LocalSlotExecutor, cmd: SlotShellCommand, args: unknown): Promise<T> =>
  await executor.execute({ type: SlotCommandType.Shell, command: cmd, args: args as Record<string, unknown> }) as T

/** Polls the stack until it is ready or failed. */
const settle = async (executor: LocalSlotExecutor, stackId: string): Promise<TestStackAnswer> => {
  const deadline = Date.now() + 60_000
  for (;;) {
    await new Promise(resolve => setTimeout(resolve, 200))
    const answer = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackStatus, { stackId })
    if (answer.ready || answer.error != null || Date.now() > deadline) return answer
  }
}

/** Polls until `check` holds. */
const until = async (check: () => boolean, ms = 30_000): Promise<void> => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) throw new Error('timed out waiting')
    await new Promise(resolve => setTimeout(resolve, 50))
  }
}

const json = async (url: string): Promise<Record<string, unknown>> => await (await fetch(url)).json() as Record<string, unknown>

/** What the library host's process holds (the e2e runner's proxy secret, `host.env`'s registry password). */
const HOST_SECRETS: Record<string, string> = {
  LLM_PROXY_SECRET: 'proxy-secret-never-in-a-target',
  DEV_REGISTRY_PASSWORD: 'registry-password-never-in-a-target',
  HOST_ONLY_FLAG: 'not-on-the-allow-list',
}

/** The host secrets in this process's environment while `body` runs, then the environment as it was. */
const withHostSecrets = async <T>(body: () => Promise<T>): Promise<T> => {
  const before = Object.fromEntries(Object.keys(HOST_SECRETS).map(name => [name, process.env[name]]))
  Object.assign(process.env, HOST_SECRETS)
  try {
    return await body()
  } finally {
    for (const [name, value] of Object.entries(before)) {
      if (value == null) delete process.env[name]
      else process.env[name] = value
    }
  }
}

/** Every stack a test brought up, brought down even when the test failed. */
const live: Array<{ executor: LocalSlotExecutor, stackId: string }> = []

beforeEach(() => { integrityHelper.forgetIntegrity() })
afterEach(async () => {
  for (const { executor, stackId } of live.splice(0)) await command(executor, SlotShellCommand.TestStackDown, { stackId })
})
afterAll(async () => { await cleanup() })

describe('viable-sdk — the local test stack', () => {
  test('a stack no browser opens (`web: false`) builds no browser bundle: its web port answers the api alone, the preview\'s bundle untouched', async () => {
    const root = await stackTree()
    const executor = executorOf(root)
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', web: false })
    live.push({ executor, stackId: up.stackId })
    const ready = await settle(executor, up.stackId)
    expect(ready.error).toBeUndefined()
    // What the stack answers is what any stack answers: the apps with their two addresses.
    expect(ready.stack?.apps).toEqual([{ name: 'main', webUrl: `http://localhost:${WEB}/`, apiUrl: `http://localhost:${PLAN.test.api.base}/api` }])

    expect(await json(`http://127.0.0.1:${WEB}/api/env`)).toMatchObject({ port: PLAN.test.api.base, DATABASE_SCHEMA: 'test_integration' })
    expect(await (await fetch(`http://127.0.0.1:${WEB}/`)).text()).not.toContain('port=')
    expect(existsSync(path.join(root, '.viable', 'stacks', up.stackId, 'web'))).toBe(false)
    // The preview's own bundle was never parked: it is the regular build's, for the preview's port.
    expect(await readFile(path.join(root, 'sources', 'web', 'dist', 'index.html'), 'utf8')).toContain(`port=${PLAN.web}`)

    expect(await command<TestStackAnswer>(executor, SlotShellCommand.TestStackDown, { stackId: up.stackId })).toEqual({ stackId: up.stackId, ready: false })
  })

  test('up: build, the hermetic servers on the test ports, the stack\'s own web; a job reaches it; down frees it all', async () => {
    const root = await stackTree()
    const executor = executorOf(root)
    // The servers start while the host's process holds its secrets: none of them reaches a server.
    const { up, ready } = await withHostSecrets(async () => {
      const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted' })
      expect(up).toMatchObject({ started: true, ready: false })
      live.push({ executor, stackId: up.stackId })
      expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted' })).error)
        .toStartWith(TestStackError.Busy)

      return { up, ready: await settle(executor, up.stackId) }
    })
    expect(ready.error).toBeUndefined()
    const apiUrl = `http://localhost:${PLAN.test.api.base}/api`
    expect(ready).toEqual({
      stackId: up.stackId, ready: true,
      stack: { stackId: up.stackId, ai: 'scripted', apps: [{ name: 'main', webUrl: `http://localhost:${WEB}/`, apiUrl }] },
    })

    const expected = {
      port: PLAN.test.api.base,
      DATABASE_SCHEMA: 'test_integration',
      VALKEY_PREFIX: `${up.stackId}:integration:`,
      HTTP_ERROR_EXPOSURE: 'development',
      APP_UNSECURE: 'true',
      TMPDIR: path.join(root, '.viable', 'stacks', up.stackId, 'tmp'),
      VIABLE_MODEL_URL: `http://127.0.0.1:${PLAN.test.model}/v1`,
      VIABLE_MODEL_KEY: `scripted-${up.stackId}`,
      VIABLE_TEST_STACK: '1',
      OPENAI_API_KEY: 'owner-key',
      FRONTEND_PORT: `${WEB}`,
      WORKER_PORT: `${PLAN.test.worker}`,
      LLM_PROXY_SECRET: null,
      DEV_REGISTRY_PASSWORD: null,
      HOST_ONLY_FLAG: null,
      ticket: true,
    }
    expect(await json(`${apiUrl}/env`)).toEqual(expected)
    // The web port proxies the api, and serves the bundle built for ITS port; the preview's is back.
    expect(await json(`http://127.0.0.1:${WEB}/api/env`)).toEqual(expected)
    expect(await (await fetch(`http://127.0.0.1:${WEB}/`)).text()).toContain(`port=${WEB}`)
    expect(await readFile(path.join(root, 'sources', 'web', 'dist', 'index.html'), 'utf8')).toContain(`port=${PLAN.web}`)
    expect(await json(`http://127.0.0.1:${PLAN.test.worker}/healtz`)).toMatchObject({ phase: 'ready' })

    // A check job against the stack receives the stack's environment.
    const job = await command<CheckJobAnswer>(executor, SlotShellCommand.CheckJobStart, {
      kind: CheckJobKind.Integration, stackId: up.stackId, deadlineAt: Date.now() + 60_000,
    })
    expect(job.error).toBeUndefined()
    let done = job
    while (done.running) {
      await new Promise(resolve => setTimeout(resolve, 150))
      done = await command<CheckJobAnswer>(executor, SlotShellCommand.CheckJobStatus, { jobId: job.jobId })
    }
    expect(done.summary).toMatchObject({ level: TestLevel.Integration, status: 'passed', passed: 1, failedTotal: 0 })

    const ticket = path.join(root, '.viable', 'stacks', up.stackId, 'tmp', 'viable-probe.json')
    expect(existsSync(ticket)).toBe(true)
    expect(await command<TestStackAnswer>(executor, SlotShellCommand.TestStackDown, { stackId: up.stackId }))
      .toEqual({ stackId: up.stackId, ready: false })
    for (const port of [PLAN.test.api.base, PLAN.test.worker, WEB]) expect(await spawnHelper.probeListening(port)).toBe(false)
    expect(existsSync(ticket)).toBe(false)
    expect(await spawnHelper.findProcesses(`${TEST_STACK_MARKER}${up.stackId}:`)).toEqual([])
    // Down is idempotent, and the stack's state says it is down.
    expect(await command<TestStackAnswer>(executor, SlotShellCommand.TestStackDown, { stackId: up.stackId }))
      .toEqual({ stackId: up.stackId, ready: false })
    expect(await command<TestStackAnswer>(executor, SlotShellCommand.TestStackStatus, { stackId: up.stackId }))
      .toEqual({ stackId: up.stackId, ready: false })
  }, 90_000)

  test('a proxied stack takes its model from the host\'s relay and runs on the e2e schema', async () => {
    const root = await stackTree()
    const released: string[] = []
    const executor = executorOf(root, {
      relay: scope => ({ url: 'http://127.0.0.1:9/v1', key: `relay-${scope}` }), release: scope => { released.push(scope) }, runId: 'run7',
    })
    // D4: a proxied model is a browser run's alone.
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'proxied', level: 'integration' })).error)
      .toStartWith(TestStackError.Invalid)
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'proxied' })
    live.push({ executor, stackId: up.stackId })
    const ready = await settle(executor, up.stackId)
    expect(ready.error).toBeUndefined()
    expect(await json(`http://127.0.0.1:${PLAN.test.api.base}/api/env`)).toMatchObject({
      DATABASE_SCHEMA: 'test_e2e', VALKEY_PREFIX: 'run7:e2e:', VIABLE_MODEL_URL: 'http://127.0.0.1:9/v1', VIABLE_MODEL_KEY: `relay-${up.stackId}`,
      // The owner's key is the relay's to spend, within its caps: no server of the stack holds it.
      OPENAI_API_KEY: '',
    })
    // An integration job never runs against the proxied stack.
    expect((await command<CheckJobAnswer>(executor, SlotShellCommand.CheckJobStart, {
      kind: CheckJobKind.Integration, stackId: up.stackId, deadlineAt: Date.now() + 10_000,
    })).error).toStartWith('check-job:invalid')
    expect(released).toEqual([])

    // The token dies with the stack — once.
    await command(executor, SlotShellCommand.TestStackDown, { stackId: up.stackId })
    await command(executor, SlotShellCommand.TestStackDown, { stackId: up.stackId })
    expect(released).toEqual([up.stackId])
  }, 90_000)

  test('a proxied stack that fails gives its relay token back', async () => {
    const root = await stackTree('console.error("cannot boot"); process.exit(3)')
    const released: string[] = []
    const executor = executorOf(root, {
      relay: scope => ({ url: 'http://127.0.0.1:9/v1', key: `relay-${scope}` }), release: scope => { released.push(scope) },
    })
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'proxied' })
    live.push({ executor, stackId: up.stackId })
    const failed = await settle(executor, up.stackId)
    expect(failed.error).toStartWith(TestStackError.Failed)
    expect(released).toEqual([up.stackId])
  }, 90_000)

  test('a down while the relay answers gives the token back once it exists, and leaves the directory free', async () => {
    const root = await stackTree()
    const released: string[] = []
    let hand: (() => void) | undefined
    const executor = executorOf(root, {
      relay: scope => new Promise(resolve => { hand = () => { resolve({ url: 'http://127.0.0.1:9/v1', key: `relay-${scope}` }) } }),
      release: scope => { released.push(scope) },
    })
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'proxied' })
    expect(up.error).toBeUndefined()
    await until(() => hand != null)
    await command(executor, SlotShellCommand.TestStackDown, { stackId: up.stackId })
    // Nothing was handed out yet, so nothing was given back.
    expect(released).toEqual([])

    hand!()
    await until(() => released.length > 0)
    expect(released).toEqual([up.stackId])
    expect(await command<TestStackAnswer>(executor, SlotShellCommand.TestStackStatus, { stackId: up.stackId })).toMatchObject({ ready: false })
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackStatus, { stackId: up.stackId })).error).toBeUndefined()
    // The cancelled bring-up ended `down`: the next stack is not refused as busy.
    const again = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted' })
    expect(again.error).toBeUndefined()
    live.push({ executor, stackId: again.stackId })
    expect((await settle(executor, again.stackId)).error).toBeUndefined()
  }, 90_000)

  test('one stack per directory holds for two ups at once; a Build waits while a stack builds the tree', async () => {
    const root = await stackTree()
    // The web build takes a while, so the stack is still building when the Build arrives.
    await writeFile(path.join(root, 'sources/web/rollup.build.mjs'),
      `await new Promise(resolve => setTimeout(resolve, 1500))\n${writer('dist/index.html', '`<html>port=${process.env.BACKEND_PORT}</html>`')}`)
    const executor = executorOf(root)
    const both = await Promise.all([
      command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted' }),
      command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted' }),
    ])
    const started = both.filter(answer => answer.error == null)
    expect(started).toHaveLength(1)
    expect(both.find(answer => answer.error != null)?.error).toStartWith(TestStackError.Busy)
    live.push({ executor, stackId: started[0].stackId })

    const build = await executor.execute({ type: SlotCommandType.Shell, command: SlotShellCommand.Build }) as { result: string | null }
    expect(build.result).toContain(`test stack ${started[0].stackId} is building this tree`)
    expect((await settle(executor, started[0].stackId)).error).toBeUndefined()
    // Up, the tree is the preview's again: a Build runs.
    expect((await executor.execute({ type: SlotCommandType.Shell, command: SlotShellCommand.Build }) as { result: string | null }).result).toBeNull()
  }, 90_000)

  test('what the servers report travels with status and down, the stack\'s secrets left behind; a stack coming up is not read', async () => {
    // A server that says what went wrong as a target's logger writes it, and what it says of being stopped.
    const say = (level: string, said: string): string => `console.error(new Date().toISOString() + ${JSON.stringify(` ${level.padEnd(5)} ${said} `)} + process.env.OPENAI_API_KEY + ' ' + process.env.DATABASE_URL)`
    const root = await stackTree(`${SERVER}
${say('INFO', '[api:boot] Listening')}
process.on('SIGTERM', () => { ${say('ERROR', '[http] Closing')}; process.exit(0) })
setInterval(() => { if (existsSync('break')) { ${say('ERROR', '[http] Request failed path=/api/orders status=500 key=')} } }, 50)
`)
    const executor = executorOf(root)
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', web: false })
    live.push({ executor, stackId: up.stackId })
    expect(up.trouble).toBeUndefined()
    const ready = await settle(executor, up.stackId)
    expect(ready.error).toBeUndefined()
    expect(ready).not.toHaveProperty('trouble')

    await writeFile(path.join(root, 'sources', 'api', 'break'), '')
    let seen = ready
    const deadline = Date.now() + 20_000
    while (seen.trouble == null && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 100))
      seen = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackStatus, { stackId: up.stackId })
    }
    expect(seen).toMatchObject({ ready: true, stack: { stackId: up.stackId } })
    expect(seen.trouble).toHaveLength(1)
    expect(seen.trouble![0].part).toBe('main:api')
    expect(seen.trouble![0].text).toStartWith('Request failed path=/api/orders status=500 key= [redacted] [redacted]')
    expect(Date.parse(seen.trouble![0].at ?? '')).toBeGreaterThan(0)

    // The folder goes with the logs: the last word is the down's, without what the servers said of being stopped.
    const down = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackDown, { stackId: up.stackId })
    expect(down).toMatchObject({ stackId: up.stackId, ready: false })
    expect(down.trouble?.map(entry => entry.text.split(' path=')[0])).toEqual(['Request failed'])
    expect(JSON.stringify([seen, down])).not.toContain('owner-key')
    expect(JSON.stringify([seen, down])).not.toContain('stack:spec')
    expect(existsSync(path.join(root, '.viable', 'stacks', up.stackId))).toBe(false)
    expect(await command<TestStackAnswer>(executor, SlotShellCommand.TestStackDown, { stackId: up.stackId })).toEqual({ stackId: up.stackId, ready: false })
  }, 90_000)

  test('a failed stack says what its servers reported before they were stopped, and its reason quotes no secret', async () => {
    const root = await stackTree('console.error(`no database at ${process.env.DATABASE_URL}`); throw new TypeError(`refused ${process.env.OPENAI_API_KEY}`)')
    const executor = executorOf(root)
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', web: false })
    live.push({ executor, stackId: up.stackId })
    const failed = await settle(executor, up.stackId)

    expect(failed.error).toStartWith(TestStackError.Failed)
    expect(failed.error).toContain('no database at [redacted]')
    expect(failed.trouble?.map(entry => entry.part)).toEqual(['main:api'])
    expect(failed.trouble![0].text).toMatch(/^TypeError: refused \[redacted\] at .*sources\/api\/dist\/index\.js/)
    // The record of the stack holds the same, for a process that comes later.
    const state = await readFile(path.join(root, '.viable', 'stacks', up.stackId, 'stack.json'), 'utf8')
    expect(JSON.parse(state)).toMatchObject({ phase: 'failed', trouble: failed.trouble })
    expect(`${JSON.stringify(failed)}${state}`).not.toContain('owner-key')
    expect(`${JSON.stringify(failed)}${state}`).not.toContain('stack:spec')
  }, 90_000)

  test('an api that dies at boot fails the stack with its log, and leaves no process behind', async () => {
    const root = await stackTree('console.error("cannot boot: no database"); process.exit(3)')
    const executor = executorOf(root)
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted' })
    live.push({ executor, stackId: up.stackId })
    const failed = await settle(executor, up.stackId)

    expect(failed.ready).toBe(false)
    expect(failed.error).toStartWith(TestStackError.Failed)
    expect(failed.error).toContain('cannot boot: no database')
    for (const port of [PLAN.test.api.base, PLAN.test.worker, WEB]) expect(await spawnHelper.probeListening(port)).toBe(false)
    // A failed stack no longer holds the directory.
    const again = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted' })
    expect(again.error).toBeUndefined()
    live.push({ executor, stackId: again.stackId })
    await settle(executor, again.stackId)
  }, 90_000)

  /**
   * A server the database refuses until its schema was dropped, the way an application is that closed a list an earlier copy
   * stored another value of; `for ever` — a fault no empty schema cures. The driver the drop goes through is the tree's: this
   * one keeps what it was told.
   */
  const refusedTree = async (forEver = false): Promise<{ root: string, dropped: () => Promise<string[]> }> => {
    const root = await stackTree(`
import { existsSync } from 'node:fs'
const fits = () => ${forEver ? 'false' : "existsSync(process.cwd() + '/../../dropped.log')"}
const ready = fits()
Bun.serve({ port: Number(process.env.BACKEND_PORT), hostname: '127.0.0.1', fetch: () => Response.json({
  phase: ready ? 'ready' : 'failed', bootId: process.env.BACKEND_BOOT_ID,
  ...(ready ? { db: { ok: true } } : { error: 'resource:postgres:sync:"' + process.env.DATABASE_SCHEMA + '"."shelf": 23514 check constraint "shelf_kind_enum" is violated by some row' }),
}) })
`)
    const log = path.join(root, 'dropped.log')
    await mkdir(path.join(root, 'node_modules', 'pg'), { recursive: true })
    await writeFile(path.join(root, 'node_modules', 'pg', 'package.json'), '{"name":"pg","version":"0.0.0","main":"index.js","type":"module"}')
    await writeFile(path.join(root, 'node_modules', 'pg', 'index.js'), `
import { appendFileSync } from 'node:fs'
class Client {
  constructor({ connectionString }) { this.url = connectionString }
  async connect() {}
  async query(sql) { appendFileSync(${JSON.stringify(log)}, this.url + ' ' + sql + '\\n') }
  async end() {}
}
export default { Client }
`)

    return { root, dropped: async () => existsSync(log) ? (await readFile(log, 'utf8')).trim().split('\n') : [] }
  }

  test('a copy the data of an earlier one refuses is emptied and started again, and is ready', async () => {
    const { root, dropped } = await refusedTree()
    const executor = executorOf(root)
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', web: false })
    live.push({ executor, stackId: up.stackId })

    expect(await settle(executor, up.stackId)).toMatchObject({ ready: true })
    // Its own schema alone, under the login the application runs with.
    expect(await dropped()).toEqual(['postgres://stack:spec@127.0.0.1:5999/stack DROP SCHEMA IF EXISTS "test_integration" CASCADE'])
  }, 90_000)

  test('a fault an empty database does not cure fails the copy after one more start, with the reason in full', async () => {
    const { root, dropped } = await refusedTree(true)
    const executor = executorOf(root)
    const up = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', web: false })
    live.push({ executor, stackId: up.stackId })
    const failed = await settle(executor, up.stackId)

    expect(failed.error).toStartWith(TestStackError.Failed)
    expect(failed.error).toContain('resource:postgres:sync:"test_integration"."shelf": 23514')
    expect(await dropped()).toHaveLength(1)
    for (const port of [PLAN.test.api.base, PLAN.test.worker, WEB]) expect(await spawnHelper.probeListening(port)).toBe(false)
  }, 90_000)

  test('refused shapes come back as typed errors, never as a throw', async () => {
    const root = await stackTree()
    const executor = executorOf(root)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'live' })).error).toStartWith(TestStackError.Invalid)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', apps: ['nope'] })).error).toStartWith(TestStackError.Invalid)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', app: 'nope' })).error).toStartWith(TestStackError.Invalid)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', app: 7 })).error).toStartWith(TestStackError.Invalid)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', level: 'unit' })).error).toStartWith(TestStackError.Invalid)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'proxied' })).error).toStartWith(TestStackError.Unavailable)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackStatus, { stackId: 'stack-000000000000' })).error).toStartWith(TestStackError.Unknown)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackDown, { stackId: 'stack-000000000000' })).error).toStartWith(TestStackError.Unknown)
    expect((await command<TestStackAnswer>(executor, SlotShellCommand.TestStackStatus, { stackId: '../x' })).error).toStartWith(TestStackError.Invalid)
    expect((await command<CheckJobAnswer>(executor, SlotShellCommand.CheckJobStart, {
      kind: CheckJobKind.Integration, stackId: 'stack-000000000000', deadlineAt: Date.now() + 10_000,
    })).error).toStartWith('check-job:unavailable: test-stack:unknown')
  })
  test('a split project: every app\'s api on its own test port, one web routing by mount; one app alone under its mount', async () => {
    const root = await splitStackTree()
    const executor = executorOf(root)
    const portOf = (index: number): number => targetPortsHelper.appPorts(PLAN, { index }).testApi

    const all = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted' })
    live.push({ executor, stackId: all.stackId })
    const ready = await settle(executor, all.stackId)
    expect(ready.error).toBeUndefined()
    expect(ready.stack?.apps).toEqual([
      { name: 'main', webUrl: `http://localhost:${WEB}/`, apiUrl: `http://localhost:${portOf(0)}/api` },
      { name: 'admin', webUrl: `http://localhost:${WEB}/admin/`, apiUrl: `http://localhost:${portOf(1)}/admin/api` },
      { name: 'backoffice', webUrl: `http://localhost:${WEB}/backoffice/`, apiUrl: `http://localhost:${portOf(2)}/backoffice/api` },
    ])
    // Through the one web port, by mount, to each app's own api and its own page built for the stack.
    expect(await json(`http://127.0.0.1:${WEB}/admin/api/env`)).toMatchObject({ port: portOf(1), DATABASE_SCHEMA: 'test_integration' })
    expect(await json(`http://127.0.0.1:${WEB}/api/env`)).toMatchObject({ port: portOf(0) })
    expect(await (await fetch(`http://127.0.0.1:${WEB}/admin/`)).text()).toContain(`admin port=${WEB}`)
    expect(await (await fetch(`http://127.0.0.1:${WEB}/`)).text()).toContain(`main port=${WEB}`)
    await command(executor, SlotShellCommand.TestStackDown, { stackId: all.stackId })
    for (const port of [portOf(0), portOf(1), portOf(2), WEB]) expect(await spawnHelper.probeListening(port)).toBe(false)

    // One app of the split project: served under its own mount, its api alone.
    const one = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', apps: ['admin'] })
    live.push({ executor, stackId: one.stackId })
    const alone = await settle(executor, one.stackId)
    expect(alone.error).toBeUndefined()
    expect(alone.stack?.apps).toEqual([
      { name: 'admin', webUrl: `http://localhost:${WEB}/admin/`, apiUrl: `http://localhost:${portOf(1)}/admin/api` },
    ])
    expect(await json(`http://127.0.0.1:${WEB}/admin/api/env`)).toMatchObject({ port: portOf(1) })
    expect(await (await fetch(`http://127.0.0.1:${WEB}/admin/`)).text()).toContain(`admin port=${WEB}`)
    expect(await spawnHelper.probeListening(portOf(0))).toBe(false)
    await command(executor, SlotShellCommand.TestStackDown, { stackId: one.stackId })

    // The app a run is about: every app comes up, that one listed first — each still on its own port and mount.
    const led = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', app: 'backoffice' })
    live.push({ executor, stackId: led.stackId })
    const first = await settle(executor, led.stackId)
    expect(first.error).toBeUndefined()
    expect(first.stack?.apps.map(app => app.name)).toEqual(['backoffice', 'main', 'admin'])
    expect(first.stack?.apps[0]).toEqual(
      { name: 'backoffice', webUrl: `http://localhost:${WEB}/backoffice/`, apiUrl: `http://localhost:${portOf(2)}/backoffice/api` },
    )
    expect(await json(`http://127.0.0.1:${WEB}/api/env`)).toMatchObject({ port: portOf(0) })
    expect(await (await fetch(`http://127.0.0.1:${WEB}/backoffice/`)).text()).toContain(`backoffice port=${WEB}`)
    await command(executor, SlotShellCommand.TestStackDown, { stackId: led.stackId })

    // With `apps`, the named app joins them and leads.
    const joined = await command<TestStackAnswer>(executor, SlotShellCommand.TestStackUp, { ai: 'scripted', apps: ['main'], app: 'admin' })
    live.push({ executor, stackId: joined.stackId })
    const pair = await settle(executor, joined.stackId)
    expect(pair.error).toBeUndefined()
    expect(pair.stack?.apps.map(app => app.name)).toEqual(['admin', 'main'])
    expect(await spawnHelper.probeListening(portOf(2))).toBe(false)
  }, 180_000)
})
