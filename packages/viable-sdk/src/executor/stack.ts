import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import p from 'node:path'

import fse from 'fs-extra'
import {
  MAIN_APP, TEST_AI_MODES, TestEnv, TestLevel, appMapHelper, targetPortsHelper,
  type AppDescriptor, type TestAiMode, type TestStackAnswer, type TestStackRef,
} from '@owlmeans/viable-common'

import { createLocalServer } from '../run/serve.js'
import { childEnvHelper } from './child-env.js'
import { makeDetachedRecordUtils } from './detached.js'
import { TARGET_SCRIPT } from './consts.local.js'
import { makeTargetEnvHelper } from './env.js'
import { healthHelper } from './health.js'
import { integrityHelper } from './integrity.js'
import { makeLayoutHelper } from './layout.js'
import { spawnHelper } from './spawn.js'
import { checkReportHelper } from './tests/report.js'
import {
  TEST_PROBE_TICKET_FILE, TEST_STACK_DIR, TEST_STACK_FILES, TEST_STACK_MARKER, TEST_STACK_READY_WINDOW, TestStackError,
} from './stack/consts.js'
import {
  TEST_PROBE_SECRET_BYTES, TEST_PROBE_TICKET_TTL, TEST_STACK_ENV, TEST_STACK_ENV_ON, TEST_STACK_ID_PATTERN, TEST_STACK_SECRET_ENV, TEST_STACK_SECRET_FILE,
  TEST_STACK_LIVE_PHASES, TEST_STACK_POLL_MS, TEST_WORKER_HEALTH_PATH, TEST_WORKER_PART,
} from './stack/consts.local.js'
import type { LocalTestStackUpArgs, TestStackDeps, TestStackHelper } from './stack/types.js'
import type { TestStackPhase, TestStackProcess, TestStackRecord, TestStackState } from './stack/types.local.js'
import type { TestModelEndpoint } from './types.js'

/** The stack of each directory, process-wide: the executor is rebuilt per call, the stack outlives it. */
const _stacks = new Map<string, TestStackRecord>()

/**
 * The hermetic test stack of a target on this machine.
 *
 * It reuses what the preview already trusts — the Build job, the target's own `dist/index.js`, the
 * local web server — and changes only what makes it hermetic: the ports (the plan's test block), the
 * schema, the key prefix, the temp directory, the model. Each app's browser bundle bakes its backend
 * port at build time, so the stack builds its own copy for its web port and puts the preview's bundle
 * back untouched.
 */
export const makeTestStackHelper = (dir: string, deps: TestStackDeps): TestStackHelper => {
  const root = p.resolve(dir)
  const log = deps.log ?? (() => undefined)
  const records = makeDetachedRecordUtils(log)
  const plan = targetPortsHelper.plan(deps.ports ?? 0)
  const layout = makeLayoutHelper(root)
  const targetEnv = makeTargetEnvHelper(root, { ports: deps.ports })
  const webPort = plan.test.web.base

  const refuse = (stackId: string, code: TestStackError, reason: string): TestStackAnswer =>
    ({ stackId, ready: false, error: `${code}: ${reason}` })

  const isMain = (app: AppDescriptor): boolean => app.name === MAIN_APP
  const scopeOf = (app: AppDescriptor): string | undefined => isMain(app) ? undefined : app.name
  const testApiPort = (app: AppDescriptor): number => targetPortsHelper.appPorts(plan, app).testApi
  const stackDir = (stackId: string): string => p.join(root, TEST_STACK_DIR, stackId)
  const ownWeb = (record: TestStackRecord, app: AppDescriptor): string => p.join(record.dir, TEST_STACK_FILES.web, app.name)

  const stateOf = (record: TestStackRecord): TestStackState => ({
    stackId: record.stackId,
    ai: record.ai,
    level: record.level,
    apps: record.apps.map(app => app.name),
    phase: record.phase,
    ...(record.error != null ? { error: record.error } : {}),
    ...(record.stack != null ? { stack: record.stack } : {}),
    pids: record.processes.map(proc => proc.pid).filter((pid): pid is number => pid != null),
    startedAt: record.startedAt,
  })

  const persist = async (record: TestStackRecord): Promise<void> =>
    await records.persist(record, p.join(record.dir, TEST_STACK_FILES.state), stateOf(record))

  const readState = async (stackId: string): Promise<TestStackState | null> =>
    await records.read<TestStackState>(p.join(stackDir(stackId), TEST_STACK_FILES.state))

  const answerOf = (record: TestStackRecord): TestStackAnswer => ({
    stackId: record.stackId,
    ready: record.phase === 'ready',
    ...(record.phase === 'ready' && record.stack != null ? { stack: record.stack } : {}),
    ...(record.error != null ? { error: record.error } : {}),
  })

  /** Every process, the web server, the ticket and the relay token — on every exit path. */
  const teardown = async (record: TestStackRecord): Promise<void> => {
    await Promise.all(record.processes.map(async proc => await spawnHelper.killGroupAndWait(proc.child)))
    if (record.server != null) {
      await record.server.close().catch(() => undefined)
      record.server = null
    }
    await fsp.rm(record.ticket, { force: true }).catch(() => undefined)
    // The token dies with the stack (§3.6), once.
    if (record.relayed === true && record.released !== true) {
      record.released = true
      try {
        await deps.tests?.release?.(record.stackId)
      } catch (error) {
        log(`test stack ${record.stackId}: the relay token was not released: ${String(error)}`)
      }
    }
  }

  /** What a previous process of this directory left behind under this stack's marker. */
  const sweep = async (stackId: string): Promise<number> => await records.sweep([TARGET_SCRIPT, `${TEST_STACK_MARKER}${stackId}:`])

  /**
   * Tear the stack down, THEN say it failed: a caller that reads the error finds every process gone and
   * the directory free for another `up`. Every bring-up step that fails returns right after this, so
   * the bring-up is over here too.
   */
  const fail = async (record: TestStackRecord, reason: string): Promise<void> => {
    if (record.phase === 'down' || record.phase === 'failed') return
    log(`test stack ${record.stackId} failed: ${reason}`)
    await teardown(record)
    // `down` may have come while the processes were being stopped.
    if ((record.phase as TestStackPhase) === 'down') return
    record.phase = 'failed'
    record.error = `${TestStackError.Failed}: ${reason}`
    record.active = false
    await persist(record)
  }

  /** A process that exited, as a reason: its code and its log's tail. */
  const exitReason = async (proc: TestStackProcess): Promise<string> => {
    const text = await fsp.readFile(proc.log, 'utf8').catch(() => '')

    return `${proc.part} exited (${proc.exitCode ?? 'signal'}) — its log ends:\n${checkReportHelper.tail(text, 2048).trim()}`
  }

  /**
   * One app's browser bundle built for the stack's web port, moved into the stack's directory, and the
   * preview's bundle put back where it was.
   */
  const buildOwnWeb = async (record: TestStackRecord, app: AppDescriptor): Promise<string | null> => {
    const dist = p.join(layout.webPath(scopeOf(app)), 'dist')
    const parked = p.join(record.dir, TEST_STACK_FILES.parked, app.name)
    const own = ownWeb(record, app)
    await fse.remove(parked)
    await fse.remove(own)
    const hadPreview = await fse.pathExists(dist)
    if (hadPreview) await fse.move(dist, parked)
    try {
      const error = await deps.shell.buildWeb(scopeOf(app), { FRONTEND_PORT: `${webPort}`, BACKEND_PORT: `${webPort}` })
      if (error != null) return `the web build of ${app.name} failed:\n${error}`
      if (!await fse.pathExists(dist)) return `the web build of ${app.name} left no dist/`
      await fse.move(dist, own)

      return null
    } finally {
      await fse.remove(dist)
      if (hadPreview) await fse.move(parked, dist)
    }
  }

  const start = (
    record: TestStackRecord, part: string, cwd: string, port: number, healthPath: string, env: Record<string, string>
  ): TestStackProcess => {
    const bootId = randomBytes(8).toString('hex')
    const logFile = p.join(record.dir, `${part}${TEST_STACK_FILES.logSuffix}`)
    const fd = fs.openSync(logFile, 'a')
    let child
    try {
      // `bun dist/index.js <marker>` exactly like the preview's processes, so `reclaimPort` recognizes a
      // leftover; the marker names the stack and the part.
      child = spawn('bun', [TARGET_SCRIPT, `${TEST_STACK_MARKER}${record.stackId}:${part}`], {
        cwd,
        detached: true,
        shell: true,
        stdio: ['ignore', fd, fd],
        // Allow-listed: the host's proxy secret, registry passwords and provider keys never reach a server.
        env: childEnvHelper.compose({ ...env, BACKEND_BOOT_ID: bootId }),
      })
    } finally {
      fs.closeSync(fd)
    }
    const proc: TestStackProcess = {
      part, child, pid: child.pid, port, bootId, healthPath, log: logFile, exited: false, exitCode: null,
    }
    child.once('exit', code => {
      proc.exited = true
      proc.exitCode = code
    })
    child.once('error', () => { proc.exited = true })
    child.unref()
    record.processes.push(proc)

    return proc
  }

  /** The key prefix of the stack's queues and cached records — its servers', and the jobs' run against it. */
  const valkeyPrefixOf = (record: TestStackRecord): string => `${deps.tests?.runId ?? record.stackId}:${record.level}:`

  /** The variables every server of the stack runs with, beyond its own port. */
  /**
   * The stacks' own sealing secret — one per tree, kept beside the stacks (`.viable/stacks/app-secret`, mode 600) so
   * credentials a stack sealed into the level's schema stay readable by the next stack (F4.0-192, F4.0-195). Never
   * the tree's `.env` value: the stacks are scratch.
   */
  const stackSecret = async (): Promise<string> => {
    const file = p.join(root, TEST_STACK_DIR, TEST_STACK_SECRET_FILE)
    const kept = await fsp.readFile(file, 'utf8').then(value => value.trim(), () => '')
    if (kept !== '') return kept
    const secret = randomBytes(32).toString('hex')
    await fsp.mkdir(p.dirname(file), { recursive: true })
    await fsp.writeFile(file, secret, { mode: 0o600, flag: 'wx' }).catch(() => undefined)

    return (await fsp.readFile(file, 'utf8')).trim()
  }

  const serverEnv = (record: TestStackRecord, model: TestModelEndpoint, secret: string): Record<string, string> => ({
    FRONTEND_PORT: `${webPort}`,
    WORKER_PORT: `${plan.test.worker}`,
    DATABASE_SCHEMA: `test_${record.level}`,
    VALKEY_PREFIX: valkeyPrefixOf(record),
    HTTP_ERROR_EXPOSURE: 'development',
    // The stack speaks plain HTTP on localhost: the api builds its URLs (the sign-in redirect) as `http://`.
    APP_UNSECURE: 'true',
    TMPDIR: p.dirname(record.ticket),
    [TestEnv.ModelUrl]: model.url,
    [TestEnv.ModelKey]: model.key,
    // What the application reads to stay inside the stack (a bot connection on the mock transport).
    [TEST_STACK_ENV]: TEST_STACK_ENV_ON,
    // The stacks' own sealing secret: the platform injects one into a slot, a tree's `.env` may hold none, and
    // server-bot refuses to save a connection without it (4.3-22-A-r10).
    [TEST_STACK_SECRET_ENV]: secret,
  })

  const bringUp = async (record: TestStackRecord): Promise<void> => {
    const model = record.ai === 'scripted'
      ? { url: `http://127.0.0.1:${plan.test.model}/v1`, key: `scripted-${record.stackId}` }
      : await deps.tests!.relay!(record.stackId)
    record.relayed = record.ai === 'proxied'
    record.model = model
    if (record.cancelled) return

    const built = await deps.shell.build()
    if (built != null) return await fail(record, `the build failed:\n${built}`)
    for (const app of record.apps) {
      if (record.cancelled) return
      const error = await buildOwnWeb(record, app)
      if (error != null) return await fail(record, error)
    }
    if (record.cancelled) return

    await fsp.mkdir(p.dirname(record.ticket), { recursive: true })
    await fsp.writeFile(record.ticket, JSON.stringify({
      secret: randomBytes(TEST_PROBE_SECRET_BYTES).toString('hex'),
      expiresAt: Date.now() + TEST_PROBE_TICKET_TTL,
    }), { mode: 0o600 })
    record.phase = 'starting'
    await persist(record)

    const worker = layout.hasWorker() ? layout.workerPath() : null
    const ports = [...record.apps.map(testApiPort), ...(worker != null ? [plan.test.worker] : []), webPort]
    for (const port of ports) {
      if (!await spawnHelper.waitForPortFree(port, 1_000) && !await spawnHelper.reclaimPort(port, TEST_STACK_MARKER)) {
        return await fail(record, `port ${port} is in use by a process this executor did not start`)
      }
    }

    const env = serverEnv(record, model, await stackSecret())
    for (const app of record.apps) {
      const cwd = layout.apiPath(scopeOf(app))
      if (!await fse.pathExists(p.join(cwd, TARGET_SCRIPT))) {
        return await fail(record, `the api of ${app.name} has no build output (${TARGET_SCRIPT})`)
      }
      start(record, app.name, cwd, testApiPort(app), appMapHelper.healthPath(app), {
        ...await targetEnv.backendEnv(app), ...env, BACKEND_PORT: `${testApiPort(app)}`,
      })
    }
    if (worker != null) {
      if (!await fse.pathExists(p.join(worker, TARGET_SCRIPT))) {
        return await fail(record, `the worker has no build output (${TARGET_SCRIPT})`)
      }
      start(record, TEST_WORKER_PART, worker, plan.test.worker, TEST_WORKER_HEALTH_PATH, {
        ...await targetEnv.backendEnv(), ...env, BACKEND_PORT: `${plan.test.worker}`,
      })
    }
    if (record.cancelled) return await teardown(record)

    const [first] = record.apps
    // Always the apps: the server itself decides whether they are routed by mount (`createLocalServer`).
    const server = createLocalServer(() => ownWeb(record, first), {
      apiPort: testApiPort(first),
      apps: record.apps.map(app => ({
        name: app.name, mount: app.mount, apiPort: testApiPort(app), webDir: () => ownWeb(record, app),
      })),
    })
    await server.listen(webPort)
    record.server = server
    await persist(record)

    const windowMs = deps.tests?.readyWindowMs ?? TEST_STACK_READY_WINDOW
    const deadline = Date.now() + windowMs
    for (;;) {
      if (record.cancelled) return await teardown(record)
      const exited = record.processes.find(proc => proc.exited)
      if (exited != null) return await fail(record, await exitReason(exited))
      const readings = await Promise.all(record.processes.map(async proc =>
        await healthHelper.readTargetHealth(proc.port, proc.bootId, 2_000, { path: proc.healthPath })))
      const terminal = readings.findIndex(reading => reading.terminal)
      if (terminal >= 0) return await fail(record, `${record.processes[terminal].part}: ${readings[terminal].reason}`)
      if (readings.every(reading => reading.ready)) break
      if (Date.now() > deadline) {
        const waiting = readings.map((reading, at) => reading.ready ? null : `${record.processes[at].part}: ${reading.reason}`)
          .filter(Boolean).join('; ')

        return await fail(record, `not ready within ${Math.round(windowMs / 1000)} s — ${waiting}`)
      }
      await spawnHelper.delay(TEST_STACK_POLL_MS)
    }
    if (record.cancelled) return await teardown(record)

    record.stack = {
      stackId: record.stackId,
      ai: record.ai,
      apps: record.apps.map(app => ({
        name: app.name,
        webUrl: `http://localhost:${webPort}/${app.mount === '' ? '' : `${app.mount}/`}`,
        apiUrl: `http://localhost:${testApiPort(app)}/${appMapHelper.apiBase(app)}`,
      })),
    }
    record.phase = 'ready'
    log(`test stack ${record.stackId} ready on web ${webPort}`)
    await persist(record)
  }

  const up: TestStackHelper['up'] = async (args: LocalTestStackUpArgs) => {
    const stackId = `stack-${randomBytes(6).toString('hex')}`
    if (args == null || typeof args !== 'object') return refuse('', TestStackError.Invalid, 'no arguments')
    if (!TEST_AI_MODES.includes(args.ai)) {
      return refuse('', TestStackError.Invalid, `ai must be one of ${TEST_AI_MODES.join(', ')}, not ${String(args.ai)}`)
    }
    const level = args.level ?? (args.ai === 'proxied' ? TestLevel.E2e : TestLevel.Integration)
    if (level !== TestLevel.Integration && level !== TestLevel.E2e) {
      return refuse('', TestStackError.Invalid, `a stack serves the integration or e2e level, not ${String(level)}`)
    }
    // D4: a proxied model is a browser run's alone; an integration stack runs on the scripted fake.
    if (args.ai === 'proxied' && level !== TestLevel.E2e) {
      return refuse('', TestStackError.Invalid, `a proxied stack serves the e2e level only, not ${level}`)
    }
    const all = layout.apps()
    const names = args.apps ?? all.map(app => app.name)
    if (!Array.isArray(names) || names.length < 1 || names.some(name => typeof name !== 'string')) {
      return refuse('', TestStackError.Invalid, 'apps must be a non-empty list of app names')
    }
    const unknown = names.filter(name => !all.some(app => app.name === name))
    if (unknown.length > 0) return refuse('', TestStackError.Invalid, `the tree serves no app named ${unknown.join(', ')}`)
    const lead = args.app
    if (lead != null && (typeof lead !== 'string' || !all.some(app => app.name === lead))) {
      return refuse('', TestStackError.Invalid, `the tree serves no app named ${String(lead)}`)
    }
    const chosen = all.filter(app => names.includes(app.name) || app.name === lead)

    const existing = _stacks.get(root)
    if (existing != null && (TEST_STACK_LIVE_PHASES.has(existing.phase) || existing.active)) {
      return refuse(existing.stackId, TestStackError.Busy, existing.active && !TEST_STACK_LIVE_PHASES.has(existing.phase)
        ? `stack ${existing.stackId} is still winding down in this directory — try again in a moment`
        : `stack ${existing.stackId} is ${existing.phase} in this directory — bring it down first`)
    }
    if (args.ai === 'proxied' && deps.tests?.relay == null) {
      return refuse('', TestStackError.Unavailable, 'a proxied stack needs the per-run model relay, and this host offers none')
    }
    const refused = await integrityHelper.integrityRefusal(root, 'Refused to bring the test stack up')
    if (refused != null) return refuse('', TestStackError.Refused, refused)

    const record: TestStackRecord = {
      stackId,
      root,
      ai: args.ai as TestAiMode,
      level,
      // The app a run is about first: the stack's first app is the one a test that names none reaches.
      apps: lead == null ? chosen : [...chosen.filter(app => app.name === lead), ...chosen.filter(app => app.name !== lead)],
      phase: 'building',
      processes: [],
      server: null,
      dir: stackDir(stackId),
      ticket: p.join(stackDir(stackId), TEST_STACK_FILES.tmp, TEST_PROBE_TICKET_FILE),
      startedAt: new Date().toISOString(),
      cancelled: false,
      active: true,
      persisting: Promise.resolve(),
    }
    _stacks.set(root, record)
    await persist(record)
    void bringUp(record)
      .catch(async error => await fail(record, String(error)))
      .finally(() => { record.active = false })

    return { stackId, started: true, ready: false }
  }

  const validRef = (ref: TestStackRef | undefined): string | null => records.idOf(ref?.stackId, TEST_STACK_ID_PATTERN)

  const status: TestStackHelper['status'] = async ref => {
    const stackId = validRef(ref)
    if (stackId == null) return refuse(String(ref?.stackId ?? ''), TestStackError.Invalid, 'not a stack id')
    const record = _stacks.get(root)
    if (record?.stackId === stackId) {
      if (record.phase === 'ready') {
        const exited = record.processes.find(proc => proc.exited)
        if (exited != null) await fail(record, await exitReason(exited))
      }

      return answerOf(record)
    }

    const state = await readState(stackId)
    if (state == null) return refuse(stackId, TestStackError.Unknown, `no stack ${stackId} in this directory`)
    if (TEST_STACK_LIVE_PHASES.has(state.phase)) {
      return refuse(stackId, TestStackError.Unknown,
        `stack ${stackId} was started by a process that is gone — bring it down and up again`)
    }

    return { stackId, ready: false, ...(state.error != null ? { error: state.error } : {}) }
  }

  const down: TestStackHelper['down'] = async ref => {
    const stackId = validRef(ref)
    if (stackId == null) return refuse(String(ref?.stackId ?? ''), TestStackError.Invalid, 'not a stack id')
    const record = _stacks.get(root)
    if (record?.stackId === stackId) {
      // Kept in memory while its bring-up winds down: `up` stays refused until no build writes the tree.
      record.cancelled = true
      await teardown(record)
      record.phase = 'down'
      record.error = undefined
      await persist(record)
    }
    const swept = await sweep(stackId)
    await fsp.rm(p.join(stackDir(stackId), TEST_STACK_FILES.tmp, TEST_PROBE_TICKET_FILE), { force: true }).catch(() => undefined)

    if (record?.stackId !== stackId) {
      const state = await readState(stackId)
      if (state == null && swept < 1) return refuse(stackId, TestStackError.Unknown, `no stack ${stackId} in this directory`)
      if (state != null && state.phase !== 'down') {
        await records.write(p.join(stackDir(stackId), TEST_STACK_FILES.state), { ...state, phase: 'down' })
      }
    }

    return { stackId, ready: false }
  }

  const envOf: TestStackHelper['envOf'] = async stackId => {
    const record = _stacks.get(root)
    if (record == null || record.stackId !== stackId) return `${TestStackError.Unknown}: no stack ${stackId} is up in this directory`
    const exited = record.processes.find(proc => proc.exited)
    if (record.phase === 'ready' && exited != null) await fail(record, await exitReason(exited))
    if (record.phase !== 'ready' || record.stack == null || record.model == null) {
      return record.error ?? `${TestStackError.Unavailable}: stack ${stackId} is not ready (${record.phase})`
    }

    return {
      ai: record.ai,
      level: record.level,
      env: {
        [TestEnv.ModelUrl]: record.model.url,
        [TestEnv.ModelKey]: record.model.key,
        [TestEnv.Apps]: JSON.stringify(record.stack.apps),
        [TestEnv.ProbeTicket]: record.ticket,
        [TestEnv.DbSchema]: `test_${record.level}`,
        [TEST_STACK_ENV]: TEST_STACK_ENV_ON,
      },
      backend: { VALKEY_PREFIX: valkeyPrefixOf(record) },
    }
  }

  return { up, status, down, envOf }
}
