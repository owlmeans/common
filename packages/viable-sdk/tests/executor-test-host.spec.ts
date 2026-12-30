import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  CheckJobKind, TestEnv, TestLevel, targetPortsHelper,
  type CheckJobAnswer, type CheckJobStartArgs, type TestStackAnswer,
} from '@owlmeans/viable-common'

import { checkJobBoundHelper } from '../src/executor/tests/bound.js'
import { createLocalServer } from '../src/run/serve.js'
import {
  TEST_STACK_DIR, TestStackError, createTestRunRegistry, makeCheckJobSupervisor, makeTestStackSupervisor, spawnHelper,
  type CheckJobPorts, type CheckJobPreloadRequest, type TestStackHelper, type TestStackIamRequest, type TestStackPorts,
} from '../src/executor/index.js'

/**
 * The test commands' host-neutral core, on ports a spec supplies — what a laptop's local executor and a slot's
 * publisher both run: the tree checked again right before each server is spawned (D6), a stack nobody takes down
 * ended at its maximum age (D10), `down` removing the stack's folder and a new run pruning the old ones (D5), the
 * host's sign-in and queue store reaching the servers and the jobs on the stack (D2, D3), and a job's deadline held
 * to the host's bound for its kind. No integrity gate of its own and no Viable tree: the ports decide.
 */
const OFFSET = targetPortsHelper.blockOffset(23)
const PLAN = targetPortsHelper.plan(OFFSET)

/** An api bundle: health with the boot id, and `/api/env` saying what it was started with. */
const SERVER = `
const port = Number(process.env.BACKEND_PORT)
const names = ['OIDC_ISSUER_URL', 'VALKEY_URL', 'VALKEY_PREFIX', 'BACKEND_HOST', 'VIABLE_TEST_STACK', 'DATABASE_SCHEMA', 'BUN_SPEC_HOST']
Bun.serve({ port, hostname: '127.0.0.1', fetch(request) {
  const at = new URL(request.url).pathname
  if (at === '/api/healtz') return Response.json({ phase: 'ready', bootId: process.env.BACKEND_BOOT_ID, db: { ok: true } })
  if (at === '/api/env') return Response.json(Object.fromEntries(names.map(name => [name, process.env[name] ?? null])))
  return new Response('not here', { status: 404 })
} })
`

const roots: string[] = []
const live: Array<{ stacks: TestStackHelper, stackId: string }> = []

const tree = async (files: Record<string, string> = {}): Promise<string> => {
  const root = await mkdtemp(path.join(tmpdir(), 'viable-sdk-host-'))
  roots.push(root)
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true })
    await writeFile(path.join(root, file), content)
  }

  return root
}

const quiet = { info: () => undefined, warn: () => undefined }

const stackPortsOf = (root: string, overrides: Partial<TestStackPorts> = {}): TestStackPorts => ({
  registry: createTestRunRegistry(),
  integrity: async () => null,
  relay: { offers: () => false, take: async () => { throw new Error('no relay in this spec') } },
  log: quiet,
  terms: { place: 'this spec', host: 'spec' },
  portOffset: OFFSET,
  keep: 3,
  apps: () => [{ name: 'main', mount: '', index: 0 }],
  buildServer: async () => null,
  buildWeb: async (_app, _env, into) => {
    await mkdir(into, { recursive: true })
    await writeFile(path.join(into, 'index.html'), '<html>stack</html>')

    return null
  },
  apiDir: () => path.join(root, 'api'),
  workerDir: () => null,
  apiEnv: async () => ({ VALKEY_PREFIX: 'app' }),
  workerEnv: async () => ({}),
  valkeyEnv: () => ({}),
  server: async () => createLocalServer,
  ...overrides,
})

/** Polls the stack until it is ready or failed. */
const settle = async (stacks: TestStackHelper, stackId: string, ms = 30_000): Promise<TestStackAnswer> => {
  const deadline = Date.now() + ms
  for (;;) {
    const answer = await stacks.status({ stackId })
    if (answer.ready || answer.error != null || Date.now() > deadline) return answer
    await new Promise(resolve => setTimeout(resolve, 50))
  }
}

afterEach(async () => {
  for (const { stacks, stackId } of live.splice(0)) await stacks.down({ stackId })
})
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true })
})

describe('viable-sdk — the test stack core on a host\'s ports', () => {
  test('the tree is checked again right before a server is spawned: a tree changed during the builds is refused (D6)', async () => {
    const root = await tree()
    const marker = path.join(root, 'spawned')
    await mkdir(path.join(root, 'api', 'dist'), { recursive: true })
    await writeFile(path.join(root, 'api', 'dist', 'index.js'), `require('node:fs').writeFileSync(${JSON.stringify(marker)}, '1')`)
    const asked: string[] = []
    const stacks = makeTestStackSupervisor(root, stackPortsOf(root, {
      // Admitted at `up`; by the time the servers start, something rewrote the tree.
      integrity: async what => {
        asked.push(what)

        return what.startsWith('Refused to start') ? `${what}: the tree changed` : null
      },
    }))
    const up = await stacks.up({ ai: 'scripted' })
    live.push({ stacks, stackId: up.stackId })
    const failed = await settle(stacks, up.stackId)

    expect(failed.error).toBe(`${TestStackError.Refused}: Refused to start the test stack: the tree changed`)
    expect(asked).toEqual(['Refused to bring the test stack up', 'Refused to start the test stack'])
    expect(existsSync(marker)).toBe(false)
  })

  test('the variables the host calls secret leave in nothing a stack quotes, whatever they look like', async () => {
    const said = 'const at = new Date().toISOString(); console.error(`${at} ERROR [crm] Refused word=${process.env.SHOP_GREETING} for ${process.env.SHOP_REGION}`);'
    const root = await tree({ 'api/dist/index.js': `${said}\n${SERVER}` })
    let asked = 0
    const env = { SHOP_GREETING: 'wintergreen', SHOP_REGION: 'europe', VALKEY_PREFIX: 'app' }
    const stacks = makeTestStackSupervisor(root, stackPortsOf(root, { apiEnv: async () => env, secretNames: () => { asked++; return ['SHOP_GREETING'] } }))
    const up = await stacks.up({ ai: 'scripted' })
    live.push({ stacks, stackId: up.stackId })
    const ready = await settle(stacks, up.stackId)

    expect(ready.ready).toBe(true)
    expect(ready.trouble?.map(entry => entry.text)).toEqual(['Refused word=[redacted] for europe'])
    expect((await stacks.down({ stackId: up.stackId })).trouble).toEqual(ready.trouble)
    expect(asked).toBe(1)

    // A server that dies is quoted with its log's end: the same holds there.
    await writeFile(path.join(root, 'api', 'dist', 'index.js'), `${said} process.exit(3)`)
    const next = await stacks.up({ ai: 'scripted' })
    live.push({ stacks, stackId: next.stackId })
    const failed = await settle(stacks, next.stackId)
    expect(failed.error).toContain('word=[redacted] for europe')
    expect(JSON.stringify(failed)).not.toContain('wintergreen')
  })

  test('a host that cannot say which variables are secret starts no server', async () => {
    const root = await tree()
    const marker = path.join(root, 'spawned')
    await mkdir(path.join(root, 'api', 'dist'), { recursive: true })
    await writeFile(path.join(root, 'api', 'dist', 'index.js'), `require('node:fs').writeFileSync(${JSON.stringify(marker)}, '1')`)
    const stacks = makeTestStackSupervisor(root, stackPortsOf(root, { secretNames: async () => { throw new Error('the project was not read') } }))
    const up = await stacks.up({ ai: 'scripted' })
    live.push({ stacks, stackId: up.stackId })

    expect((await settle(stacks, up.stackId)).error).toBe(`${TestStackError.Failed}: Error: the project was not read`)
    expect(existsSync(marker)).toBe(false)
  })

  test('a stack nobody takes down ends at its maximum age, and frees the tree (D10)', async () => {
    const root = await tree()
    // A bring-up that never ends: only the stack's own bound ends it.
    const stacks = makeTestStackSupervisor(root, stackPortsOf(root, {
      buildServer: async () => await new Promise<string | null>(() => undefined), maxAgeMs: 50,
    }))
    const up = await stacks.up({ ai: 'scripted' })
    live.push({ stacks, stackId: up.stackId })

    expect((await settle(stacks, up.stackId)).error).toStartWith(`${TestStackError.Failed}: it outlived its maximum age`)
    expect(stacks.building()).toBeNull()
  })

  test('a stack in use lives past its maximum age, its ticket renewed under the same secret; unused, it ends', async () => {
    const root = await tree({ 'api/dist/index.js': SERVER })
    const maxAgeMs = 1_500
    const stacks = makeTestStackSupervisor(root, stackPortsOf(root, { maxAgeMs }))
    const up = await stacks.up({ ai: 'scripted' })
    live.push({ stacks, stackId: up.stackId })
    expect((await settle(stacks, up.stackId)).ready).toBe(true)
    const file = path.join(root, TEST_STACK_DIR, up.stackId, 'tmp', 'viable-probe.json')
    const ticket = async (): Promise<{ secret: string, expiresAt: number }> => JSON.parse(await readFile(file, 'utf8'))
    const first = await ticket()

    // Twice its age in small steps, each a status read as the browser makes before every action.
    const until = Date.now() + 2 * maxAgeMs
    while (Date.now() < until) {
      expect((await stacks.status({ stackId: up.stackId })).ready).toBe(true)
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    const last = await ticket()
    expect(last.secret).toBe(first.secret)
    expect(last.expiresAt).toBeGreaterThan(first.expiresAt + maxAgeMs)

    await new Promise(resolve => setTimeout(resolve, maxAgeMs + 500))
    expect((await stacks.status({ stackId: up.stackId })).error).toStartWith(`${TestStackError.Failed}: it outlived its maximum age`)
    expect(existsSync(file)).toBe(false)
  }, 60_000)

  test('two ups at once: the tree is claimed before the first await, so one is busy', async () => {
    const root = await tree()
    let hold: (() => void) | undefined
    const gate = new Promise<void>(resolve => { hold = resolve })
    const stacks = makeTestStackSupervisor(root, stackPortsOf(root, {
      server: async () => { await gate; return createLocalServer },
      buildServer: async () => 'not in this test',
    }))
    const both = Promise.all([stacks.up({ ai: 'scripted' }), stacks.up({ ai: 'scripted' })])
    hold!()
    const answers = await both
    expect(answers.filter(answer => answer.error == null)).toHaveLength(1)
    expect(answers.find(answer => answer.error != null)?.error).toStartWith(TestStackError.Busy)
    live.push({ stacks, stackId: answers.find(answer => answer.error == null)!.stackId })
  })

  test('the host\'s sign-in and queue store reach the servers and the jobs; down stops them and removes the folder (D2, D3, D5)', async () => {
    const root = await tree({ 'api/dist/index.js': SERVER })
    const requests: TestStackIamRequest[] = []
    let stopped = 0
    const ports = stackPortsOf(root, {
      valkeyEnv: (stack, base) => ({ VALKEY_URL: 'redis://127.0.0.1:6999/3', VALKEY_PREFIX: base.VALKEY_PREFIX ?? stack.stackId }),
      childEnv: () => ({ BUN_SPEC_HOST: 'host-own' }),
      iam: {
        open: async request => {
          requests.push(request)

          return {
            env: { OIDC_ISSUER_URL: 'http://127.0.0.1:1/oidc' },
            jobEnv: { VIABLE_TEST_IAM_RESET: 'http://127.0.0.1:1/reset' },
            identities: path.join(request.tmp, 'identities.json'),
            cookies: persona => persona === 'owner' ? [{ name: 'session', value: 'owner' }] : null,
            stop: async () => { stopped++ },
          }
        },
      },
    })
    const stacks = makeTestStackSupervisor(root, ports)
    const up = await stacks.up({ ai: 'scripted' })
    live.push({ stacks, stackId: up.stackId })
    const ready = await settle(stacks, up.stackId)
    expect(ready.error).toBeUndefined()
    expect(ready.ready).toBe(true)

    const tmp = path.join(root, TEST_STACK_DIR, up.stackId, 'tmp')
    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({
      stackId: up.stackId, port: PLAN.test.iam, tmp, apps: [{ name: 'main' }],
      webs: [`http://localhost:${PLAN.test.web.base}`, `http://127.0.0.1:${PLAN.test.web.base}`],
    })
    expect(requests[0].ticket.secret).toMatch(/^[0-9a-f]{64}$/)

    const seen = await (await fetch(`http://127.0.0.1:${PLAN.test.api.base}/api/env`)).json() as Record<string, unknown>
    expect(seen).toEqual({
      OIDC_ISSUER_URL: 'http://127.0.0.1:1/oidc', VALKEY_URL: 'redis://127.0.0.1:6999/3', VALKEY_PREFIX: 'app',
      BACKEND_HOST: 'localhost', VIABLE_TEST_STACK: '1', DATABASE_SCHEMA: 'test_integration', BUN_SPEC_HOST: 'host-own',
    })

    const env = await stacks.envOf(up.stackId)
    if (typeof env === 'string') throw new Error(env)
    expect(env.env).toMatchObject({
      [TestEnv.Identities]: path.join(tmp, 'identities.json'), [TestEnv.Stack]: '1', VIABLE_TEST_IAM_RESET: 'http://127.0.0.1:1/reset',
    })
    expect(env.backend).toEqual({ VALKEY_URL: 'redis://127.0.0.1:6999/3', VALKEY_PREFIX: 'app' })
    expect(await stacks.personaCookies(up.stackId, 'owner')).toEqual([{ name: 'session', value: 'owner' }])
    expect(await stacks.personaCookies(up.stackId, 'guest')).toBeNull()

    expect(await stacks.down({ stackId: up.stackId })).toEqual({ stackId: up.stackId, ready: false })
    expect(stopped).toBe(1)
    expect(existsSync(path.join(root, TEST_STACK_DIR, up.stackId))).toBe(false)
    expect(await spawnHelper.probeListening(PLAN.test.api.base)).toBe(false)
    expect(await stacks.personaCookies(up.stackId, 'owner')).toBeNull()
  })

  test('a new stack keeps only the newest stack folders, and leaves what is not a stack alone (D5)', async () => {
    const root = await tree()
    const dir = path.join(root, TEST_STACK_DIR)
    const old = Array.from({ length: 5 }, (_, at) => `stack-${String(at).padStart(12, '0')}`)
    for (const [at, stackId] of old.entries()) {
      await mkdir(path.join(dir, stackId), { recursive: true })
      const when = new Date(Date.now() - (old.length - at) * 60_000)
      await utimes(path.join(dir, stackId), when, when)
    }
    await writeFile(path.join(dir, 'app-secret'), 'kept')
    const stacks = makeTestStackSupervisor(root, stackPortsOf(root, { buildServer: async () => 'not in this test' }))
    const up = await stacks.up({ ai: 'scripted' })
    live.push({ stacks, stackId: up.stackId })
    await settle(stacks, up.stackId)

    const left = (await readdir(dir)).sort()
    expect(left).toEqual(['app-secret', ...old.slice(-2), up.stackId].sort())
  })
})

const JOB_FILES: Record<string, string> = {
  'tests/preload.ts': `
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = process.env.VIABLE_TEST_ARTIFACTS
if (dir != null) {
  mkdirSync(dir, { recursive: true })
  const names = ['VIABLE_TEST_STACK', 'VIABLE_TEST_IAM_RESET', 'VALKEY_URL', 'VALKEY_PREFIX', 'DATABASE_URL', 'BUN_SPEC_HOST', 'OPENAI_PROXY_URL']
  writeFileSync(dir + '/seen.json', JSON.stringify(Object.fromEntries(names.map(name => [name, process.env[name] ?? null]))))
}
`,
  'tests/unit/pass.test.ts': `
import { expect, test } from 'bun:test'
test('adds up', () => { expect(1 + 1).toBe(2) })
`,
  'tests/unit/hang.test.ts': `
import { test } from 'bun:test'
test('hangs', async () => { await new Promise(() => {}) }, 600_000)
`,
  'tests/integration/flow.test.ts': `
import { expect, test } from 'bun:test'
test('runs', () => { expect(true).toBe(true) })
`,
}

const jobPortsOf = (overrides: Partial<CheckJobPorts> = {}): CheckJobPorts => ({
  registry: createTestRunRegistry(),
  integrity: async () => null,
  relay: { offers: () => false, take: async () => { throw new Error('no relay in this spec') } },
  log: quiet,
  terms: { place: 'this spec', host: 'spec' },
  keep: 3,
  apps: () => ['main'],
  stacks: { envOf: async stackId => `${TestStackError.Unknown}: no stack ${stackId} is up in this spec` },
  jobEnv: async (level): Promise<Record<string, string>> => level === TestLevel.Unit ? {} : { DATABASE_URL: 'postgres://spec@127.0.0.1:5999/tree' },
  preload: async () => './tests/preload.ts',
  ...overrides,
})

const finished = async (jobs: ReturnType<typeof makeCheckJobSupervisor>, jobId: string): Promise<CheckJobAnswer> => {
  for (;;) {
    await new Promise(resolve => setTimeout(resolve, 150))
    const answer = await jobs.status({ jobId })
    if (!answer.running) return answer
  }
}

const startArgs = (args: Partial<CheckJobStartArgs>): CheckJobStartArgs =>
  ({ kind: CheckJobKind.Unit, deadlineAt: Date.now() + 120_000, ...args }) as CheckJobStartArgs

describe('viable-sdk — the check-job core on a host\'s ports', () => {
  test('a job on a stack takes the stack\'s queue store and sign-in reset, and the host\'s preload is asked with them (D3)', async () => {
    const root = await tree(JOB_FILES)
    const preloads: CheckJobPreloadRequest[] = []
    const previous = process.env.OPENAI_PROXY_URL
    process.env.OPENAI_PROXY_URL = 'http://proxy.host:8080/v1'
    try {
      const jobs = makeCheckJobSupervisor(root, jobPortsOf({
        childEnv: () => ({ BUN_SPEC_HOST: 'host-own' }),
        stacks: {
          envOf: async () => ({
            ai: 'scripted', level: TestLevel.Integration,
            env: { [TestEnv.ModelUrl]: 'http://127.0.0.1:1/v1', [TestEnv.ModelKey]: 'scripted', [TestEnv.Stack]: '1', VIABLE_TEST_IAM_RESET: 'http://127.0.0.1:1/reset' },
            backend: { VALKEY_URL: 'redis://127.0.0.1:6999/3', VALKEY_PREFIX: 'app' },
          }),
        },
        preload: async request => {
          preloads.push(request)

          return './tests/preload.ts'
        },
      }))
      const started = await jobs.start(startArgs({ kind: CheckJobKind.Integration, stackId: 'stack-000000000001' }))
      expect(started.error).toBeUndefined()
      const done = await finished(jobs, started.jobId)
      expect(done.summary).toMatchObject({ status: 'passed', passed: 1 })

      const seen = JSON.parse(await readFile(path.join(root, `.viable/tests/${started.jobId}/artifacts/seen.json`), 'utf8'))
      expect(seen).toEqual({
        VIABLE_TEST_STACK: '1', VIABLE_TEST_IAM_RESET: 'http://127.0.0.1:1/reset', VALKEY_URL: 'redis://127.0.0.1:6999/3',
        VALKEY_PREFIX: 'app', DATABASE_URL: 'postgres://spec@127.0.0.1:5999/tree', BUN_SPEC_HOST: 'host-own',
        // The OpenAI proxy's settings are the host's: they never reach a target process.
        OPENAI_PROXY_URL: null,
      })
      expect(preloads).toHaveLength(1)
      expect(preloads[0]).toMatchObject({ level: TestLevel.Integration, dir: path.join(root, `.viable/tests/${started.jobId}`) })
      expect(preloads[0].stack?.VIABLE_TEST_IAM_RESET).toBe('http://127.0.0.1:1/reset')
    } finally {
      if (previous == null) delete process.env.OPENAI_PROXY_URL
      else process.env.OPENAI_PROXY_URL = previous
    }
  }, 60_000)

  test('a job\'s deadline is held to the host\'s bound for its kind, whatever it asked for', async () => {
    const root = await tree(JOB_FILES)
    const jobs = makeCheckJobSupervisor(root, jobPortsOf({ watchdog: kind => kind === CheckJobKind.Unit ? 1_500 : 60_000 }))
    const started = await jobs.start(startArgs({ files: ['tests/unit/hang.test.ts'] }))
    expect(started.error).toBeUndefined()

    expect(await finished(jobs, started.jobId)).toMatchObject({ done: true, timedOut: true })
  }, 60_000)

  test('without a host\'s bound a job has the time of the tests it runs, counted in its files or in its whole scope', async () => {
    const body = (tests: number): string => Array.from({ length: tests }, (_, at) => `test('t${at}', () => {})`).join('\n')
    const root = await tree({
      'tests/unit/a.test.ts': `${body(3)}\nit.each([1, 2])('each', () => {})\nconst latest = (n) => n\nlatest(1)`,
      'tests/unit/deep/b.spec.tsx': body(4), 'tests/unit/helper.ts': body(9),
    })
    expect(await checkJobBoundHelper.testsOf(root, 'tests/unit', ['tests/unit/a.test.ts'])).toBe(4)
    expect(await checkJobBoundHelper.testsOf(root, 'tests/unit', [])).toBe(8)
    expect(await checkJobBoundHelper.testsOf(root, 'tests/none', [])).toBe(0)

    const MIN = 60_000
    expect(checkJobBoundHelper.boundOf(0)).toBe(20 * MIN)
    // A suite of two hundred tests was cut at its kind's ten minutes.
    expect(checkJobBoundHelper.boundOf(200)).toBe(1_015 * MIN)
    // One timer's reach: a later one fires at once.
    expect(checkJobBoundHelper.boundOf(1_000_000)).toBe(2_147_483_647)
  })

  test('a new job keeps only the newest runs of its folder (D5)', async () => {
    const root = await tree(JOB_FILES)
    const old = Array.from({ length: 5 }, (_, at) => `unit-${String(at).padStart(12, '0')}`)
    for (const [at, jobId] of old.entries()) {
      const dir = path.join(root, '.viable/tests', jobId)
      await mkdir(dir, { recursive: true })
      await writeFile(path.join(dir, 'job.json'), JSON.stringify({ jobId, kind: 'unit', answer: { jobId, running: false, done: true } }))
      const when = new Date(Date.now() - (old.length - at) * 60_000)
      await utimes(path.join(dir, 'job.json'), when, when)
      await utimes(dir, when, when)
    }
    const jobs = makeCheckJobSupervisor(root, jobPortsOf())
    const started = await jobs.start(startArgs({ files: ['tests/unit/pass.test.ts'] }))
    await finished(jobs, started.jobId)

    expect((await readdir(path.join(root, '.viable/tests'))).sort()).toEqual([...old.slice(-2), started.jobId].sort())
  }, 60_000)
})
