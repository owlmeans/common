import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  SlotCommandType, SlotShellCommand, TARGET_API_BASE, TARGET_API_PORT, TARGET_BOOTCHECK_MARKER, TARGET_WEB_PORT, TARGET_WORKER_PORT,
  appMapHelper, targetPortsHelper,
} from '@owlmeans/viable-common'
import { integrityHelper, makeLocalSlotExecutor, makeTargetEnvHelper, spawnHelper } from '../src/executor/index.js'
import { makeLocalRunHelper } from '../src/run/local.js'
import { makeRunStateHelper } from '../src/run/state.js'
import { makeListeningFixture } from './listening-fixture.js'
import { makeSplitTreeFixture } from './split-tree-fixture.js'

/**
 * The `ports` option of the local executor, the run helpers and `makeTargetEnvHelper`: one offset shifts
 * every port a run binds (`targetPortsHelper.plan`), and offset 0 — or no option at all — composes
 * exactly today's environment, key for key and byte for byte. The trees and their tiny servers are test
 * data; the offsets sit in blocks far from anything a developer runs.
 */
const { oneAppTree, splitTree, materialize, cleanup } = makeSplitTreeFixture('sdk-ports-spec', 'viable-sdk-ports-')

const ADMIN = { name: 'admin', mount: 'admin', index: 1 }
const ROOT_ENV = 'DATABASE_URL=postgres://ports:spec@127.0.0.1:5999/ports\nAPP_SECRET=kept\n'

/** Answers its health path on the port its env names, and says which port and base that was. */
const SERVER = `
const port = Number(process.env.BACKEND_PORT)
const base = process.env.BACKEND_BASE_URL ?? 'api'
Bun.serve({ port, hostname: '127.0.0.1', fetch(request) {
  const at = new URL(request.url).pathname
  return at === '/' + base + '/healtz' || at === '/healtz'
    ? Response.json({ phase: 'ready', bootId: process.env.BACKEND_BOOT_ID, db: { ok: true }, port, base })
    : new Response('not here', { status: 404 })
} })
`

const withServers = async (root: string, packages: string[]): Promise<string> => {
  await writeFile(path.join(root, '.env'), ROOT_ENV)
  for (const pkg of packages) {
    await mkdir(path.join(root, 'sources', pkg, 'dist'), { recursive: true })
    await writeFile(path.join(root, 'sources', pkg, 'dist', 'index.js'), SERVER)
  }

  return root
}

const database = makeListeningFixture()

beforeAll(database.open)
beforeEach(() => { integrityHelper.forgetIntegrity() })
afterAll(async () => {
  database.close()
  await cleanup()
})

describe('viable-sdk — the ports option', () => {
  test('offset 0 and no option compose today\'s environment byte for byte', async () => {
    const root = await withServers(await materialize(splitTree()), [])
    const today = makeTargetEnvHelper(root)
    for (const helper of [makeTargetEnvHelper(root, {}), makeTargetEnvHelper(root, { ports: 0 })]) {
      expect(JSON.stringify(await helper.backendEnv())).toBe(JSON.stringify(await today.backendEnv()))
      expect(JSON.stringify(await helper.backendEnv(ADMIN))).toBe(JSON.stringify(await today.backendEnv(ADMIN)))
      expect(JSON.stringify(await helper.frontendEnv())).toBe(JSON.stringify(await today.frontendEnv()))
      expect(JSON.stringify(await helper.frontendEnv(ADMIN))).toBe(JSON.stringify(await today.frontendEnv(ADMIN)))
    }

    // And today's is the constants', in today's key order, the target's own values after the defaults.
    expect(await today.backendEnv()).toEqual({
      BACKEND_PORT: `${TARGET_API_PORT}`,
      BACKEND_HOST: 'localhost',
      BACKEND_BASE_URL: TARGET_API_BASE,
      FRONTEND_HOST: 'localhost',
      FRONTEND_PORT: `${TARGET_WEB_PORT}`,
      BASE_URL: '',
      WORKER_PORT: `${TARGET_WORKER_PORT}`,
      DATABASE_URL: 'postgres://ports:spec@127.0.0.1:5999/ports',
      APP_SECRET: 'kept',
    })
    expect(Object.keys(await today.backendEnv())).toEqual([
      'BACKEND_PORT', 'BACKEND_HOST', 'BACKEND_BASE_URL', 'FRONTEND_HOST', 'FRONTEND_PORT', 'BASE_URL', 'WORKER_PORT',
      'DATABASE_URL', 'APP_SECRET',
    ])
    const admin = await today.backendEnv(ADMIN)
    expect(admin.BACKEND_PORT).toBe(`${appMapHelper.apiPort(ADMIN)}`)
    expect(admin).toMatchObject(appMapHelper.apiEnvOf(ADMIN))
  })

  test('an offset shifts every port and nothing else: the same keys, in the same order', async () => {
    const root = await withServers(await materialize(splitTree()), [])
    const offset = targetPortsHelper.blockOffset(3)
    const plan = targetPortsHelper.plan(offset)
    const today = makeTargetEnvHelper(root)
    const shifted = makeTargetEnvHelper(root, { ports: offset })

    const main = await shifted.backendEnv()
    expect([main.BACKEND_PORT, main.FRONTEND_PORT, main.WORKER_PORT]).toEqual([
      `${TARGET_API_PORT + offset}`, `${TARGET_WEB_PORT + offset}`, `${TARGET_WORKER_PORT + offset}`,
    ])
    expect(main.BACKEND_PORT).toBe(`${plan.api}`)
    expect(Object.keys(main)).toEqual(Object.keys(await today.backendEnv()))
    expect({ ...main, BACKEND_PORT: '', FRONTEND_PORT: '', WORKER_PORT: '' })
      .toEqual({ ...await today.backendEnv(), BACKEND_PORT: '', FRONTEND_PORT: '', WORKER_PORT: '' })

    const admin = await shifted.backendEnv(ADMIN)
    expect(admin.BACKEND_PORT).toBe(`${appMapHelper.apiPort(ADMIN) + offset}`)
    expect(admin.BACKEND_PORT).toBe(`${targetPortsHelper.appPorts(plan, ADMIN).api}`)
    expect(Object.keys(admin)).toEqual(Object.keys(await today.backendEnv(ADMIN)))

    for (const app of [undefined, ADMIN]) {
      const web = await shifted.frontendEnv(app)
      expect([web.FRONTEND_PORT, web.BACKEND_PORT]).toEqual([`${plan.web}`, `${plan.web}`])
      expect(Object.keys(web)).toEqual(Object.keys(await today.frontendEnv(app)))
    }
  })

  test('the executor\'s boot check binds the plan\'s boot-check port', async () => {
    const offset = targetPortsHelper.blockOffset(21)
    const plan = targetPortsHelper.plan(offset)
    const root = await withServers(await materialize(oneAppTree()), ['api'])
    await writeFile(path.join(root, '.env'), ROOT_ENV.replace('5999', `${database.port()}`))
    const executor = makeLocalSlotExecutor(root, { ports: offset })
    const started = await executor.execute({ type: SlotCommandType.Shell, command: SlotShellCommand.BootCheck, args: { skipBuild: true } }) as { started?: boolean }
    expect(started.started).toBe(true)
    let status: { done: boolean, result: string | null, phase: string | null }
    for (;;) {
      await new Promise(resolve => setTimeout(resolve, 250))
      status = await executor.execute({ type: SlotCommandType.Shell, command: SlotShellCommand.BootCheckStatus, args: {} }) as typeof status
      if (status.done) break
    }
    expect(status).toMatchObject({ result: null, phase: 'ready' })
    // The check's process is gone and its port free again.
    expect(await spawnHelper.probeListening(plan.bootCheck)).toBe(false)
  }, 60_000)

  test('the run state starts the api and the worker on the plan\'s ports', async () => {
    const offset = targetPortsHelper.blockOffset(22)
    const plan = targetPortsHelper.plan(offset)
    const root = await withServers(await materialize(oneAppTree()), ['api', 'worker'])
    const state = makeRunStateHelper(root, { ports: offset })
    const api = await state.startApi()
    const worker = await state.startWorker()
    try {
      expect(api.port).toBe(plan.api)
      expect(worker?.port).toBe(plan.worker)
      for (const [port, at] of [[plan.api, `/${TARGET_API_BASE}/healtz`], [plan.worker, '/healtz']] as const) {
        let answer: Response | null = null
        for (let tries = 0; tries < 100 && answer == null; tries++) {
          answer = await fetch(`http://127.0.0.1:${port}${at}`).catch(() => null)
          if (answer == null) await new Promise(resolve => setTimeout(resolve, 100))
        }
        expect(((await answer!.json()) as { port: number }).port).toBe(port)
      }
    } finally {
      await spawnHelper.killPidGroupAndWait(api.pid)
      await spawnHelper.killPidGroupAndWait(worker?.pid)
    }
  }, 60_000)

  test('a local run of a split tree serves every app on the plan\'s ports', async () => {
    const offset = targetPortsHelper.blockOffset(23)
    const plan = targetPortsHelper.plan(offset)
    const root = await withServers(await materialize(splitTree()), ['api', 'admin-api', 'backoffice-api', 'worker'])
    const run = makeLocalRunHelper(root, { ports: offset })
    try {
      const result = await run.runLocal({ build: false })
      expect(result.error).toBeUndefined()
      expect([result.api, result.web, result.worker]).toEqual([plan.api, plan.web, plan.worker])
      expect(result.apps?.find(app => app.name === 'admin')).toEqual({
        name: 'admin', mount: 'admin', url: `http://localhost:${plan.web}/admin/`, api: targetPortsHelper.appPorts(plan, ADMIN).api,
      })

      // Through the web port's proxy, by mount, to the app's own api.
      let answer: { port?: number, base?: string } | null = null
      for (let tries = 0; tries < 100 && answer?.port == null; tries++) {
        answer = await fetch(`http://127.0.0.1:${plan.web}/admin/api/healtz`).then(async res => await res.json() as typeof answer).catch(() => null)
        if (answer?.port == null) await new Promise(resolve => setTimeout(resolve, 100))
      }
      expect(answer).toMatchObject({ port: targetPortsHelper.appPorts(plan, ADMIN).api, base: 'admin/api' })
    } finally {
      await run.stopLocal()
    }
    expect(await spawnHelper.probeListening(plan.web)).toBe(false)
  }, 60_000)
  test('a boot check ends its own project\'s left-over and leaves another project\'s check at work, beside which it finds a port', async () => {
    const ports = targetPortsHelper.blockOffset(17)
    const { bootCheck } = targetPortsHelper.plan(ports)
    const [mine, other] = [await withServers(await materialize(oneAppTree()), ['api']), await withServers(await materialize(oneAppTree()), ['api'])]
    const held = async (root: string): Promise<number> => {
      const lane = spawn('bun', ['dist/index.js', TARGET_BOOTCHECK_MARKER], {
        cwd: path.join(root, 'sources', 'api'), detached: true, stdio: 'ignore', env: { ...process.env, BACKEND_PORT: `${bootCheck}` },
      })
      for (let tries = 0; tries < 100 && !await spawnHelper.probeListening(bootCheck); tries++) {
        await new Promise(resolve => setTimeout(resolve, 100))
      }
      expect(await spawnHelper.probeListening(bootCheck)).toBe(true)

      return lane.pid!
    }
    const checked = async (): Promise<unknown> => {
      const args = { skipBuild: true, wait: true }
      const executor = makeLocalSlotExecutor(mine, { ports })

      return await executor.execute({ type: SlotCommandType.Shell, command: SlotShellCommand.BootCheck, args })
    }
    await writeFile(path.join(mine, '.env'), `DATABASE_URL=postgres://ports:spec@127.0.0.1:${database.port()}/ports\n`)

    const leftover = await held(mine)
    expect(await checked()).toMatchObject({ result: null })
    expect(spawnHelper.isAlive(leftover)).toBe(false)

    const atWork = await held(other)
    try {
      expect(await checked()).toMatchObject({ result: null })
      expect(spawnHelper.isAlive(atWork)).toBe(true)
      expect(await spawnHelper.probeListening(bootCheck)).toBe(true)
      expect(await spawnHelper.probeListening(bootCheck + 500)).toBe(false)
    } finally {
      await spawnHelper.killPidGroupAndWait(atWork, { term: 2_000, kill: 2_000 })
    }
  }, 90_000)

  test('two port blocks do not interfere: a reclaim in one block kills only the holder of its own port', async () => {
    // Composed at runtime, so this file's own text never matches a search for it — and no real lane's
    // process carries it either.
    const marker = ['--viable', 'ports', 'spec', process.pid].join('-')
    const [zero, one] = [24, 9].map(block => targetPortsHelper.plan(targetPortsHelper.blockOffset(block)).bootCheck)
    const root = await withServers(await materialize(oneAppTree()), ['api'])
    const cwd = path.join(root, 'sources', 'api')
    const start = (port: number) => spawn('bun', ['dist/index.js', marker], {
      cwd, detached: true, stdio: 'ignore', env: { ...process.env, BACKEND_PORT: `${port}` },
    })
    const lanes = [start(zero), start(one)]
    try {
      for (const port of [zero, one]) {
        for (let tries = 0; tries < 100 && !await spawnHelper.probeListening(port); tries++) {
          await new Promise(resolve => setTimeout(resolve, 100))
        }
        expect(await spawnHelper.probeListening(port)).toBe(true)
      }

      // Both lanes carry the script and the marker; only the holder of the reclaimed port goes.
      expect(await spawnHelper.reclaimPort(one, marker)).toBe(true)
      expect(await spawnHelper.probeListening(one)).toBe(false)
      expect(spawnHelper.isAlive(lanes[0].pid)).toBe(true)
      expect(await spawnHelper.probeListening(zero)).toBe(true)

      // A busy port whose holder carries no such marker is not ours: nothing is killed.
      expect(await spawnHelper.reclaimPort(zero, `${marker}-other`)).toBe(false)
      expect(await spawnHelper.probeListening(zero)).toBe(true)
    } finally {
      for (const lane of lanes) await spawnHelper.killPidGroupAndWait(lane.pid, { term: 2_000, kill: 2_000 })
    }
  }, 60_000)
})
