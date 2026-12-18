import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import type { ChildProcess, spawn as nodeSpawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { SlotCommandType, SlotShellCommand, SubProject, targetPortsHelper, type SlotShellResult } from '@owlmeans/viable-common'
import {
  childEnvHelper, integrityHelper, makeLocalSlotExecutor, runBootCheck, spawnHelper,
} from '../src/executor/index.js'
import { makeRunStateHelper } from '../src/run/state.js'
import { makeSplitTreeFixture } from './split-tree-fixture.js'

/**
 * D4: no host secret reaches a target process. The boot check, the run state and the shell commands start
 * their children from `childEnvHelper`'s allow-list, never from the whole `process.env` — PATH, HOME and the
 * like pass, the caller's own values pass, the target reads its own `.env`; a shell command (an install) also
 * gets the package registry's location when it carries no credential. The trees are test data.
 */
const { oneAppTree, splitTree, materialize, cleanup } = makeSplitTreeFixture('sdk-child-env-spec', 'viable-sdk-child-env-')

/** What the host process holds while the children start: secrets, a host-only flag, two registry settings. */
const HOST: Record<string, string> = {
  VIABLE_SPEC_HOST_SECRET: 'host-secret-never-in-a-target',
  LLM_PROXY_SECRET: 'proxy-secret-never-in-a-target',
  HOST_ONLY_FLAG: 'not-on-the-allow-list',
  BUN_CONFIG_REGISTRY: 'http://127.0.0.1:4873/',
  NPM_CONFIG_REGISTRY: 'https://someone:hunter2@registry.example/',
}

const NAMES = [...Object.keys(HOST), 'PATH', 'HOME', 'DATABASE_URL', 'APP_SECRET', 'BACKEND_BOOT_ID', 'VIABLE_SPEC_OWN']

/** A script that prints the names it sees between markers. */
const PRINT = `process.stdout.write("ENV<<" + JSON.stringify(Object.fromEntries(${JSON.stringify(NAMES)}.map(n => [n, process.env[n] ?? null]))) + ">>ENV")`

/** The names a run's child saw, read from its own `seen.json`. */
const SNAPSHOT = `import { writeFileSync } from 'node:fs'
writeFileSync('seen.json', JSON.stringify(Object.fromEntries(${JSON.stringify(NAMES)}.map(n => [n, process.env[n] ?? null]))))
`

const seenIn = (text: string | null): Record<string, string | null> => {
  const match = /ENV<<(.*?)>>ENV/s.exec(text ?? '')
  expect(match).not.toBeNull()

  return JSON.parse(match![1]) as Record<string, string | null>
}

const settle = async (file: string): Promise<Record<string, string | null>> => {
  for (let tries = 0; tries < 150 && !existsSync(file); tries++) await new Promise(resolve => setTimeout(resolve, 100))

  return JSON.parse(await readFile(file, 'utf8')) as Record<string, string | null>
}

const NO_HOST_VALUE = { VIABLE_SPEC_HOST_SECRET: null, LLM_PROXY_SECRET: null, HOST_ONLY_FLAG: null, NPM_CONFIG_REGISTRY: null }

let before: Record<string, string | undefined> = {}
beforeEach(() => {
  integrityHelper.forgetIntegrity()
  before = Object.fromEntries(Object.keys(HOST).map(name => [name, process.env[name]]))
  Object.assign(process.env, HOST)
})
afterEach(() => {
  for (const [name, value] of Object.entries(before)) {
    if (value == null) delete process.env[name]
    else process.env[name] = value
  }
})
afterAll(async () => { await cleanup() })

describe('viable-sdk — children start from the allow-list', () => {
  test('a shell command gets the allow-list, its own values and a credential-free registry; never a host secret', async () => {
    const root = await materialize(oneAppTree())
    const result = await makeLocalSlotExecutor(root).execute({
      type: SlotCommandType.Shell, command: SlotShellCommand.Bun,
      args: { args: `-e '${PRINT}; process.exit(17)'`, options: { subproject: SubProject.Api, env: { VIABLE_SPEC_OWN: 'mine' } } },
    }) as SlotShellResult

    expect(seenIn(result.result)).toMatchObject({
      ...NO_HOST_VALUE, BUN_CONFIG_REGISTRY: HOST.BUN_CONFIG_REGISTRY, PATH: process.env.PATH, HOME: process.env.HOME ?? null, VIABLE_SPEC_OWN: 'mine',
    })

    // The two spawn paths of the shell commands, called directly: a command without env, a target script.
    expect(seenIn(await spawnHelper.runCommand(`bun -e '${PRINT}; process.exit(3)'`, { cwd: root }))).toMatchObject({
      ...NO_HOST_VALUE, BUN_CONFIG_REGISTRY: HOST.BUN_CONFIG_REGISTRY, PATH: process.env.PATH,
    })
    const scripted = path.join(root, 'scripted')
    await mkdir(scripted, { recursive: true })
    await writeFile(path.join(scripted, 'package.json'), JSON.stringify({ name: 'scripted', scripts: { build: `bun -e '${PRINT}; process.exit(3)'` } }))
    // `bun run` puts the tree's `node_modules/.bin` in front of the host's PATH.
    expect(seenIn(await spawnHelper.runScript('build', scripted, { VIABLE_SPEC_OWN: 'mine' }))).toMatchObject({
      ...NO_HOST_VALUE, BUN_CONFIG_REGISTRY: HOST.BUN_CONFIG_REGISTRY, PATH: expect.stringContaining(process.env.PATH!), VIABLE_SPEC_OWN: 'mine',
    })
  }, 60_000)

  test('a registry location passes to a command only without a credential, and only by its own names', () => {
    const parent = {
      PATH: '/bin', BUN_CONFIG_REGISTRY: 'https://registry.example/', npm_config_registry: 'http://a:b@registry.example/',
      NPM_CONFIG_REGISTRY: 'not a url', BUN_CONFIG_TOKEN: 'secret', BUN_CONFIG_REGISTRY_EXTRA: 'https://x.example/',
    }
    expect(childEnvHelper.composeCommand({ OWN: '1' }, parent)).toEqual({ PATH: '/bin', BUN_CONFIG_REGISTRY: 'https://registry.example/', OWN: '1' })
    // `compose` is unchanged: no registry setting ever, a removal by `undefined` honoured.
    expect(childEnvHelper.compose({}, parent)).toEqual({ PATH: '/bin' })
    expect(childEnvHelper.composeCommand({ PATH: undefined }, parent)).toEqual({ BUN_CONFIG_REGISTRY: 'https://registry.example/' })
  })

  test('the outbound proxy passes to every child, its credential cut out; the bypass list as set', () => {
    const parent = {
      PATH: '/bin', HTTPS_PROXY: 'http://someone:hunter2@proxy.corp:3128', http_proxy: 'proxy.corp:3128',
      HTTP_PROXY: 'http://user@proxy.corp:8080/', https_proxy: 'http://:@', NO_PROXY: 'localhost,127.0.0.1,.corp', no_proxy: '.internal',
      ALL_PROXY_TOKEN: 'secret', PROXY_PASSWORD: 'secret',
    }
    const expected = {
      PATH: '/bin', HTTPS_PROXY: 'http://proxy.corp:3128', http_proxy: 'proxy.corp:3128', HTTP_PROXY: 'http://proxy.corp:8080/',
      NO_PROXY: 'localhost,127.0.0.1,.corp', no_proxy: '.internal',
    }
    // A test stack's servers and a check job (`compose`) as an install (`composeCommand`): both reach the network.
    expect(childEnvHelper.compose({}, parent)).toEqual(expected)
    expect(childEnvHelper.composeCommand({}, parent)).toEqual(expected)
    // The caller's own value still wins.
    expect(childEnvHelper.compose({ HTTPS_PROXY: undefined }, parent)).not.toHaveProperty('HTTPS_PROXY')
  })

  test('the boot check starts the backend with the allow-list and its own env only', async () => {
    let seen: NodeJS.ProcessEnv | undefined
    const spawn = ((_command: string, _args: string[], options: { env?: NodeJS.ProcessEnv }) => {
      seen = options.env
      const child = new EventEmitter() as unknown as ChildProcess
      Object.assign(child, { pid: undefined, stdout: new EventEmitter(), stderr: new EventEmitter() })

      return child
    }) as unknown as typeof nodeSpawn
    const report = await runBootCheck({
      port: targetPortsHelper.plan(targetPortsHelper.blockOffset(6)).bootCheck, marker: '--viable-child-env-spec', cwd: process.cwd(),
      env: { DATABASE_URL: 'postgres://spec@127.0.0.1:5999/spec', APP_SECRET: 'the-target-own' }, bootId: 'boot-1', spawn, ddlWindowMs: 0,
      readHealth: async () => ({ ready: true, terminal: false, reason: '', foreign: false, dbOk: true }),
    })

    expect(report).toMatchObject({ ok: true, phase: 'ready' })
    expect(Object.fromEntries(NAMES.map(name => [name, seen?.[name] ?? null]))).toEqual({
      ...NO_HOST_VALUE, BUN_CONFIG_REGISTRY: null, PATH: process.env.PATH!, HOME: process.env.HOME ?? null,
      DATABASE_URL: 'postgres://spec@127.0.0.1:5999/spec', APP_SECRET: 'the-target-own', BACKEND_BOOT_ID: 'boot-1', VIABLE_SPEC_OWN: null,
    })
  })

  test('the run state starts the api, another app\'s api and the worker with the allow-list and the target\'s own .env', async () => {
    const offset = targetPortsHelper.blockOffset(7)
    const root = await materialize(splitTree())
    await writeFile(path.join(root, '.env'), 'DATABASE_URL=postgres://run@127.0.0.1:5999/run\nAPP_SECRET=the-target-own\n')
    for (const pkg of ['api', 'admin-api', 'worker']) {
      await mkdir(path.join(root, 'sources', pkg, 'dist'), { recursive: true })
      await writeFile(path.join(root, 'sources', pkg, 'dist', 'index.js'), SNAPSHOT)
    }
    const state = makeRunStateHelper(root, { ports: offset })
    const started = [
      await state.startApi({ VIABLE_SPEC_OWN: 'mine' }),
      await state.startApi({}, { name: 'admin', mount: 'admin', index: 1 }),
      await state.startWorker(),
    ]
    try {
      for (const pkg of ['api', 'admin-api', 'worker']) {
        const seen = await settle(path.join(root, 'sources', pkg, 'seen.json'))
        expect({ pkg, ...seen }).toMatchObject({
          pkg, ...NO_HOST_VALUE, BUN_CONFIG_REGISTRY: null, PATH: process.env.PATH,
          DATABASE_URL: 'postgres://run@127.0.0.1:5999/run', APP_SECRET: 'the-target-own',
        })
        expect(seen.BACKEND_BOOT_ID).not.toBeNull()
      }
      expect((await settle(path.join(root, 'sources', 'api', 'seen.json'))).VIABLE_SPEC_OWN).toBe('mine')
    } finally {
      for (const one of started) await spawnHelper.killPidGroupAndWait(one?.pid, { term: 2_000, kill: 2_000 })
    }
  }, 60_000)
})
