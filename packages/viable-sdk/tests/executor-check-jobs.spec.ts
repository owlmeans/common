import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  CheckJobKind, SlotCommandType, SlotShellCommand, TARGET_DIAG_SCRIPT, TestEnv,
  type CheckJobAnswer, type CheckJobStartArgs, type TestRunReport,
} from '@owlmeans/viable-common'
import { spawn } from 'node:child_process'
import {
  CHECK_CASE_NAMES, CHECK_JOB_MARKER, CheckJobError, integrityHelper, makeLocalSlotExecutor, spawnHelper,
  type LocalTestOptions,
} from '../src/executor/index.js'
import { makeSplitTreeFixture } from './split-tree-fixture.js'

/**
 * The local check jobs on a tiny target: `bun test` composed by the executor (the preload a file in the
 * fixture), the JUnit report read into a bounded summary, a file that fails to load reported from the
 * exit code and the log (bun leaves it out of the JUnit file), a stop that takes the whole process group
 * down, and the diagnostics script run through the same job mechanism. Offline: temporary directories,
 * no network beyond loopback.
 */
const { oneAppTree, materialize, cleanup } = makeSplitTreeFixture('sdk-check-spec', 'viable-sdk-check-')

const TEST_FILES: Record<string, string> = {
  // The preload records what the level's process received, so the env table is checked from inside.
  'tests/preload.ts': `
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = process.env.VIABLE_TEST_ARTIFACTS
if (dir != null) {
  mkdirSync(dir, { recursive: true })
  const names = ${JSON.stringify(Object.values(TestEnv))}
  writeFileSync(dir + '/preload-env.json', JSON.stringify(Object.fromEntries(names.map(name => [name, process.env[name] ?? null]))))
  const host = ${JSON.stringify(['LLM_PROXY_SECRET', 'LLM_PROXY_URL', 'DEV_REGISTRY_PASSWORD', 'SPEC_PROVIDER_API_KEY', 'SPEC_AUTH_TOKEN', 'HOST_ONLY_FLAG', 'DATABASE_URL', 'VALKEY_URL', 'VALKEY_PREFIX', 'PATH', 'HOME'])}
  writeFileSync(dir + '/preload-host.json', JSON.stringify(Object.fromEntries(host.map(name => [name, process.env[name] ?? null]))))
}
`,
  'tests/unit/pass.test.ts': `
import { expect, test } from 'bun:test'
test('adds up [AC:US-AB1/C1]', () => { expect(1 + 1).toBe(2) })
`,
  'tests/unit/fail.test.ts': `
import { describe, expect, test } from 'bun:test'
describe('math', () => { test('is wrong [AC:US-AB1/C2]', () => { expect(1).toBe(2) }) })
`,
  'tests/unit/broken.test.ts': `
throw new Error('boom at load')
`,
  // A test that starts a grandchild in its own group and never ends: what a stop must take down.
  'tests/unit/hang.test.ts': `
import { test } from 'bun:test'
import { writeFileSync } from 'node:fs'
test('hangs', async () => {
  const child = Bun.spawn(['bun', '-e', 'setInterval(() => {}, 1000)'], { stdio: ['ignore', 'ignore', 'ignore'] })
  writeFileSync(process.env.VIABLE_TEST_ARTIFACTS + '/child.pid', String(child.pid))
  await new Promise(() => {})
}, 600_000)
`,
  'tests/integration/db.test.ts': `
import { expect, test } from 'bun:test'
test('runs', () => { expect(true).toBe(true) })
`,
  'tests/e2e/flow.test.ts': `
import { expect, test } from 'bun:test'
test('runs', () => { expect(true).toBe(true) })
`,
  // The diagnostics script records what reached it, so the marker staying with bun is checked too.
  'scripts/viable-diag.ts': `
import { readFileSync, writeFileSync } from 'node:fs'
const argv = process.argv.slice(2)
const at = (flag: string) => { const index = argv.indexOf(flag); return index < 0 ? null : argv[index + 1] }
const request = at('--request')
writeFileSync(at('--out')!, JSON.stringify({
  argv, request: request == null ? null : JSON.parse(readFileSync(request, 'utf8')), secret: process.env.LLM_PROXY_SECRET ?? null,
}))
`,
}

const tree = async (withDiag = false): Promise<string> => {
  const files = { ...oneAppTree(), ...TEST_FILES }
  if (withDiag) {
    const manifest = JSON.parse(files['package.json']!) as Record<string, unknown>
    files['package.json'] = JSON.stringify({ ...manifest, scripts: { 'viable:diag': TARGET_DIAG_SCRIPT } })
  }

  const root = await materialize(files)
  await writeFile(path.join(root, '.env'), `DATABASE_URL=${TREE_DATABASE_URL}\nVALKEY_URL=${TREE_VALKEY_URL}\n`)

  return root
}

/** The tree's own database — what a job must reach, whatever the host's shell exports. */
const TREE_DATABASE_URL = 'postgres://tree:spec@127.0.0.1:5999/tree'
const TREE_VALKEY_URL = 'redis://127.0.0.1:6999/0'

/** What a developer's shell or the library host holds, and no target process may see. */
const HOST_SECRETS: Record<string, string> = {
  LLM_PROXY_SECRET: 'proxy-secret-never-in-a-target',
  LLM_PROXY_URL: 'http://127.0.0.1:9/never',
  DEV_REGISTRY_PASSWORD: 'registry-password-never-in-a-target',
  SPEC_PROVIDER_API_KEY: 'provider-key-never-in-a-target',
  SPEC_AUTH_TOKEN: 'token-never-in-a-target',
  HOST_ONLY_FLAG: 'not-on-the-allow-list',
  DATABASE_URL: 'postgres://host:shell@127.0.0.1:5999/somebody-elses',
}

/** Runs `body` with the host secrets in this process's environment, then puts the environment back. */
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

const executorOf = (root: string, tests: LocalTestOptions = {}) =>
  makeLocalSlotExecutor(root, { tests: { preload: () => './tests/preload.ts', ...tests } })

const command = async (root: string, cmd: SlotShellCommand, args: unknown, tests?: LocalTestOptions): Promise<CheckJobAnswer> =>
  await executorOf(root, tests).execute({ type: SlotCommandType.Shell, command: cmd, args: args as Record<string, unknown> }) as CheckJobAnswer

const startJob = async (root: string, args: Partial<CheckJobStartArgs>): Promise<CheckJobAnswer> =>
  await command(root, SlotShellCommand.CheckJobStart, { deadlineAt: Date.now() + 120_000, ...args })

/** Polls the job the way a remote caller does, until it reports an end. */
const settle = async (root: string, jobId: string): Promise<CheckJobAnswer> => {
  for (;;) {
    await new Promise(resolve => setTimeout(resolve, 150))
    const answer = await command(root, SlotShellCommand.CheckJobStatus, { jobId })
    if (!answer.running) return answer
  }
}

const run = async (root: string, args: Partial<CheckJobStartArgs>): Promise<CheckJobAnswer> => {
  const started = await startJob(root, args)
  expect(started.error).toBeUndefined()
  expect(started).toMatchObject({ started: true, running: true })

  return await settle(root, started.jobId)
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)

    return true
  } catch {
    return false
  }
}

const waitFor = async (check: () => boolean, ms = 30_000): Promise<void> => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) throw new Error('timed out waiting')
    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

beforeEach(() => { integrityHelper.forgetIntegrity() })
afterAll(async () => { await cleanup() })

describe('viable-sdk — local check jobs', () => {
  test('a level run: one passing and one failing file, read from the JUnit report into a bounded summary', async () => {
    const root = await tree()
    const answer = await run(root, { kind: CheckJobKind.Unit, files: ['tests/unit/pass.test.ts', 'tests/unit/fail.test.ts'] })

    expect(answer).toMatchObject({ done: true, exitCode: 1 })
    expect(answer.summary).toMatchObject({ level: 'unit', status: 'failed', passed: 1, failedTotal: 1, runId: answer.jobId })
    expect(answer.summary!.failed[0]).toMatchObject({ name: 'is wrong [AC:US-AB1/C2]', file: 'tests/unit/fail.test.ts', criteria: ['US-AB1/C2'] })
    expect(answer.summary!.failed[0].excerpt).toContain('Expected: 2')
    expect(answer.reportRef).toBe(`.viable/tests/${answer.jobId}/report.json`)

    const report = JSON.parse(await readFile(path.join(root, answer.reportRef!), 'utf8')) as TestRunReport
    expect(report.status).toBe('failed')
    expect(report.setupError).toBeUndefined()
    expect(report.cases.map(item => [item.name, item.status]).sort()).toEqual([
      ['adds up [AC:US-AB1/C1]', 'passed'], ['is wrong [AC:US-AB1/C2]', 'failed'],
    ])
    expect(report.cases.find(item => item.status === 'failed')).toMatchObject({ expected: '2', received: '1' })
    expect(existsSync(path.join(root, `.viable/tests/${answer.jobId}/junit.xml`))).toBe(true)

    // The unit level's process received exactly the unit variables of the env table.
    const env = JSON.parse(await readFile(path.join(root, `.viable/tests/${answer.jobId}/artifacts/preload-env.json`), 'utf8'))
    expect(env[TestEnv.ModelUrl]).toMatch(/^http:\/\/127\.0\.0\.1:3300\/v1$/)
    expect(env[TestEnv.ModelKey]).toBe(`scripted-${answer.jobId}`)
    expect(env[TestEnv.Artifacts]).toBe(path.join(root, `.viable/tests/${answer.jobId}/artifacts`))
    for (const name of [TestEnv.Apps, TestEnv.ProbeTicket, TestEnv.DbSchema, TestEnv.Identities, TestEnv.ChromiumArgs, TestEnv.Stack]) {
      expect(env[name]).toBeNull()
    }
  }, 60_000)

  test('a file that fails to load: no JUnit file at all — the exit code and the log say it (setupError)', async () => {
    const root = await tree()
    const answer = await run(root, { kind: CheckJobKind.Unit, files: ['tests/unit/broken.test.ts'] })

    expect(existsSync(path.join(root, `.viable/tests/${answer.jobId}/junit.xml`))).toBe(false)
    expect(answer).toMatchObject({ done: true, exitCode: 1 })
    expect(answer.summary).toMatchObject({ status: 'error', passed: 0, failedTotal: 1 })
    expect(answer.summary!.failed[0]).toMatchObject({ name: CHECK_CASE_NAMES.load, file: 'tests/unit/broken.test.ts' })
    expect(answer.summary!.failed[0].message).toContain('boom at load')
    const report = JSON.parse(await readFile(path.join(root, answer.reportRef!), 'utf8')) as TestRunReport
    expect(report.setupError).toContain('tests/unit/broken.test.ts: ')
    expect(report.setupError).toContain('boom at load')
  }, 60_000)

  test('a load failure beside a passing file: the run is an error, the passing case still reported', async () => {
    const root = await tree()
    const answer = await run(root, { kind: CheckJobKind.Unit, files: ['tests/unit/pass.test.ts', 'tests/unit/broken.test.ts'] })

    expect(answer.summary).toMatchObject({ status: 'error', passed: 1, failedTotal: 1 })
    expect(answer.summary!.failed[0].name).toBe(CHECK_CASE_NAMES.load)
  }, 60_000)

  test('criteria select their tagged tests through one composed name pattern', async () => {
    const root = await tree()
    const answer = await run(root, { kind: CheckJobKind.Unit, files: ['tests/unit/pass.test.ts', 'tests/unit/fail.test.ts'], criteria: ['US-AB1/C1'] })

    expect(answer).toMatchObject({ done: true, exitCode: 0 })
    expect(answer.summary).toMatchObject({ status: 'passed', passed: 1, failedTotal: 0 })
  }, 60_000)

  test('stop kills the whole process group — the test process and what it started', async () => {
    const root = await tree()
    const started = await startJob(root, { kind: CheckJobKind.Unit, files: ['tests/unit/hang.test.ts'] })
    expect(started.started).toBe(true)
    const pidFile = path.join(root, `.viable/tests/${started.jobId}/artifacts/child.pid`)
    await waitFor(() => existsSync(pidFile))
    const grandchild = Number(await readFile(pidFile, 'utf8'))
    expect(alive(grandchild)).toBe(true)
    expect((await spawnHelper.findProcesses(`${CHECK_JOB_MARKER}${started.jobId}`)).length).toBeGreaterThan(0)

    const stopped = await command(root, SlotShellCommand.CheckJobStop, { jobId: started.jobId })
    expect(stopped).toMatchObject({ running: false, done: true })
    expect(stopped.summary?.status).toBe('stopped')
    await waitFor(() => !alive(grandchild), 5_000)
    expect(await spawnHelper.findProcesses(`${CHECK_JOB_MARKER}${started.jobId}`)).toEqual([])

    // A stop is idempotent, and a status read after it answers the same final state.
    expect((await command(root, SlotShellCommand.CheckJobStop, { jobId: started.jobId })).summary?.status).toBe('stopped')
    expect((await command(root, SlotShellCommand.CheckJobStatus, { jobId: started.jobId })).summary?.status).toBe('stopped')
  }, 60_000)

  test('a job past its deadline is killed and reported timed out', async () => {
    const root = await tree()
    const started = await startJob(root, { kind: CheckJobKind.Unit, files: ['tests/unit/hang.test.ts'], deadlineAt: Date.now() + 2_000 })
    const answer = await settle(root, started.jobId)

    expect(answer).toMatchObject({ done: true, timedOut: true })
    expect(answer.summary?.status).toBe('error')
  }, 60_000)

  test('diagnostics run `bun run viable:diag` as a job: the marker stays with bun, the output is the report', async () => {
    const root = await tree(true)
    await writeFile(path.join(root, 'diag-request.json'), JSON.stringify({ files: ['sources/api/src/index.ts'] }))
    const answer = await withHostSecrets(async () => await run(root, { kind: CheckJobKind.Diagnostics, request: 'diag-request.json' }))

    expect(answer).toMatchObject({ done: true, exitCode: 0, reportRef: `.viable/diag/${answer.jobId}.json` })
    expect(answer.error).toBeUndefined()
    const output = JSON.parse(await readFile(path.join(root, answer.reportRef!), 'utf8'))
    expect(output.request).toEqual({ files: ['sources/api/src/index.ts'] })
    expect(output.argv).toEqual(['--request', 'diag-request.json', '--out', answer.reportRef])
    expect(output.secret).toBeNull()

    const none = await startJob(await tree(), { kind: CheckJobKind.Diagnostics })
    expect(none.error).toStartWith(CheckJobError.Unavailable)
  }, 60_000)

  test('refused shapes come back as typed errors, never as a throw', async () => {
    const root = await tree()
    expect((await startJob(root, { kind: 'smoke' as never })).error).toStartWith(CheckJobError.Invalid)
    expect((await startJob(root, { kind: CheckJobKind.Unit, deadlineAt: Date.now() - 1 })).error).toStartWith(CheckJobError.Invalid)
    expect((await startJob(root, { kind: CheckJobKind.Unit, files: ['../outside.test.ts'] })).error).toStartWith(CheckJobError.Invalid)
    expect((await startJob(root, { kind: CheckJobKind.Unit, files: ['tests/integration/x.test.ts'] })).error).toStartWith(CheckJobError.Invalid)
    expect((await startJob(root, { kind: CheckJobKind.Unit, criteria: ['not a ref'] })).error).toStartWith(CheckJobError.Invalid)
    expect((await startJob(root, { kind: CheckJobKind.Unit, app: 'nope' })).error).toStartWith(CheckJobError.Invalid)
    expect((await startJob(root, { kind: CheckJobKind.Integration, app: 'main' })).error).toStartWith(CheckJobError.Unavailable)
    // A proxied model is a browser run's alone (D4): any other level is refused as invalid, relay or not.
    expect((await startJob(root, { kind: CheckJobKind.Unit, ai: 'proxied' })).error).toStartWith(CheckJobError.Invalid)
    const relay = { relay: (scope: string) => ({ url: 'http://127.0.0.1:9/v1', key: `relay-${scope}` }) }
    for (const kind of [CheckJobKind.Unit, CheckJobKind.Integration]) {
      expect((await command(root, SlotShellCommand.CheckJobStart, { kind, ai: 'proxied', deadlineAt: Date.now() + 10_000 }, relay)).error)
        .toStartWith(CheckJobError.Invalid)
    }
    expect((await startJob(root, { kind: CheckJobKind.E2e, ai: 'proxied' })).error).toStartWith(CheckJobError.Unavailable)
    expect((await command(root, SlotShellCommand.CheckJobStatus, { jobId: 'unit-000000000000' })).error).toStartWith(CheckJobError.Unknown)
    expect((await command(root, SlotShellCommand.CheckJobStatus, { jobId: '../../etc' })).error).toStartWith(CheckJobError.Invalid)
    expect((await command(root, SlotShellCommand.CheckJobStop, {})).error).toStartWith(CheckJobError.Invalid)

    // One test-level job at a time per directory.
    const first = await startJob(root, { kind: CheckJobKind.Unit, files: ['tests/unit/hang.test.ts'] })
    const second = await startJob(root, { kind: CheckJobKind.Unit })
    expect(second.error).toStartWith(CheckJobError.Busy)
    await command(root, SlotShellCommand.CheckJobStop, { jobId: first.jobId })

    // A tree that is no longer the generated application runs nothing.
    await writeFile(path.join(root, 'package.json'), JSON.stringify({ name: 'x', scripts: { postinstall: 'echo hi' } }))
    integrityHelper.forgetIntegrity()
    expect((await startJob(root, { kind: CheckJobKind.Unit })).error).toStartWith(CheckJobError.Refused)
  }, 60_000)
  test('a job runs with an allow-listed environment: no host secret, the tree\'s own DATABASE_URL and VALKEY_URL', async () => {
    const root = await tree()
    const answer = await withHostSecrets(async () => await run(root, { kind: CheckJobKind.Integration }))
    expect(answer.summary).toMatchObject({ status: 'passed', passed: 1 })

    const seen = JSON.parse(await readFile(path.join(root, `.viable/tests/${answer.jobId}/artifacts/preload-host.json`), 'utf8'))
    for (const name of ['LLM_PROXY_SECRET', 'LLM_PROXY_URL', 'DEV_REGISTRY_PASSWORD', 'SPEC_PROVIDER_API_KEY', 'SPEC_AUTH_TOKEN', 'HOST_ONLY_FLAG']) {
      expect(seen[name]).toBeNull()
    }
    expect(seen.DATABASE_URL).toBe(TREE_DATABASE_URL)
    expect(seen.VALKEY_URL).toBe(TREE_VALKEY_URL)
    // No stack, no stack key prefix: the tree's own (`.env`) or none.
    expect(seen.VALKEY_PREFIX).toBeNull()
    expect(seen.PATH).toBe(process.env.PATH)
    expect(seen.HOME).toBe(process.env.HOME ?? null)
  }, 60_000)

  test('a proxied e2e job gives its relay token back when it ends', async () => {
    const root = await tree()
    const released: string[] = []
    const tests: LocalTestOptions = {
      relay: scope => ({ url: 'http://127.0.0.1:9/v1', key: `relay-${scope}` }),
      release: scope => { released.push(scope) },
    }
    const started = await command(root, SlotShellCommand.CheckJobStart, { kind: CheckJobKind.E2e, ai: 'proxied', deadlineAt: Date.now() + 60_000 }, tests)
    expect(started.error).toBeUndefined()
    const done = await settle(root, started.jobId)
    expect(done.summary).toMatchObject({ status: 'passed' })
    await waitFor(() => released.length > 0, 5_000)
    expect(released).toEqual([started.jobId])
  }, 60_000)

  test('a proxied job that never launches gives its own relay token back', async () => {
    const root = await tree()
    // The jobs' directory is a file: the job's own folder cannot be made after the relay handed out its token.
    await mkdir(path.join(root, '.viable'), { recursive: true })
    await writeFile(path.join(root, '.viable', 'tests'), 'not a directory')
    const released: string[] = []
    const tests: LocalTestOptions = {
      relay: scope => ({ url: 'http://127.0.0.1:9/v1', key: `relay-${scope}` }),
      release: scope => { released.push(scope) },
    }
    await expect(command(root, SlotShellCommand.CheckJobStart, { kind: CheckJobKind.E2e, ai: 'proxied', deadlineAt: Date.now() + 60_000 }, tests))
      .rejects.toThrow()
    expect(released).toHaveLength(1)
    expect(released[0]).toStartWith('e2e-')
  })

  test('a deadline further ahead than one timer reaches runs the job, never kills it at once', async () => {
    const root = await tree()
    const answer = await run(root, { kind: CheckJobKind.Unit, files: ['tests/unit/pass.test.ts'], deadlineAt: Date.now() + 30 * 24 * 60 * 60_000 })

    expect(answer.timedOut).toBeUndefined()
    expect(answer.summary?.status).toBe('passed')
  }, 60_000)

  test('a job a gone process started is killed past its persisted deadline, and frees the directory', async () => {
    const root = await tree()
    // Another process starts the job and exits: its deadline timer dies with it, the detached job keeps running.
    const script = `
import { makeLocalSlotExecutor } from ${JSON.stringify(path.join(import.meta.dir, '../src/executor/index.ts'))}
const executor = makeLocalSlotExecutor(${JSON.stringify(root)}, { tests: { preload: () => './tests/preload.ts' } })
const answer = await executor.execute({ type: 'shell', command: ${JSON.stringify(SlotShellCommand.CheckJobStart)}, args: {
  kind: 'unit', files: ['tests/unit/hang.test.ts'], deadlineAt: Date.now() + 3_000,
} })
console.log(JSON.stringify(answer))
process.exit(0)
`
    const first = await new Promise<CheckJobAnswer>((resolve, reject) => {
      const child = spawn('bun', ['-e', script], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] })
      let out = ''
      child.stdout.on('data', chunk => { out += String(chunk) })
      child.once('exit', () => {
        try { resolve(JSON.parse(out.trim().split('\n').pop()!) as CheckJobAnswer) } catch (error) { reject(error) }
      })
    })
    expect(first).toMatchObject({ started: true, running: true })
    const pidFile = path.join(root, `.viable/tests/${first.jobId}/artifacts/child.pid`)
    try {
      await waitFor(() => existsSync(pidFile))
      const grandchild = Number(await readFile(pidFile, 'utf8'))
      await new Promise(resolve => setTimeout(resolve, 3_500))
      expect((await spawnHelper.findProcesses(`${CHECK_JOB_MARKER}${first.jobId}`)).length).toBeGreaterThan(0)

      // The next start finds it past its deadline: killed, answered timed out, the directory free.
      const second = await run(root, { kind: CheckJobKind.Unit, files: ['tests/unit/pass.test.ts'] })
      expect(second.summary?.status).toBe('passed')
      expect(await command(root, SlotShellCommand.CheckJobStatus, { jobId: first.jobId })).toMatchObject({ running: false, done: true, timedOut: true })
      await waitFor(() => !alive(grandchild), 5_000)
    } finally {
      await command(root, SlotShellCommand.CheckJobStop, { jobId: first.jobId })
    }
  }, 60_000)

  test('one test job per directory holds across a restart of the executor\'s process', async () => {
    const root = await tree()
    // Another process starts the job and exits — the job is detached and keeps running.
    const script = `
import { makeLocalSlotExecutor } from ${JSON.stringify(path.join(import.meta.dir, '../src/executor/index.ts'))}
const executor = makeLocalSlotExecutor(${JSON.stringify(root)}, { tests: { preload: () => './tests/preload.ts' } })
const answer = await executor.execute({ type: 'shell', command: ${JSON.stringify(SlotShellCommand.CheckJobStart)}, args: {
  kind: 'unit', files: ['tests/unit/hang.test.ts'], deadlineAt: Date.now() + 60_000,
} })
console.log(JSON.stringify(answer))
process.exit(0)
`
    const first = await new Promise<CheckJobAnswer>((resolve, reject) => {
      const child = spawn('bun', ['-e', script], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] })
      let out = ''
      child.stdout.on('data', chunk => { out += String(chunk) })
      child.once('exit', () => {
        try { resolve(JSON.parse(out.trim().split('\n').pop()!) as CheckJobAnswer) } catch (error) { reject(error) }
      })
    })
    expect(first).toMatchObject({ started: true, running: true })
    try {
      await waitFor(() => existsSync(path.join(root, `.viable/tests/${first.jobId}/artifacts/child.pid`)))
      const second = await startJob(root, { kind: CheckJobKind.Unit, files: ['tests/unit/pass.test.ts'] })
      expect(second.error).toStartWith(CheckJobError.Busy)
      expect(second.error).toContain(first.jobId)
    } finally {
      await command(root, SlotShellCommand.CheckJobStop, { jobId: first.jobId })
    }
    // Once it is gone, the directory is free again.
    const third = await run(root, { kind: CheckJobKind.Unit, files: ['tests/unit/pass.test.ts'] })
    expect(third.summary?.status).toBe('passed')
  }, 60_000)
})
