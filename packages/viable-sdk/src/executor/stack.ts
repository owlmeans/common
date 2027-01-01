import { randomBytes } from 'node:crypto'
import fsp from 'node:fs/promises'
import p from 'node:path'

import {
  TEST_AI_MODES, TEST_STACK_ON, TestEnv, TestLevel, appMapHelper, targetPortsHelper,
  slotDatabaseHelper, type SlotAppClaim, type TestAiMode, type TestStackAnswer, type TestStackRef, type TestStackTrouble,
} from '@owlmeans/viable-common'

import { childEnvHelper } from './child-env.js'
import { makeDetachedRecordUtils } from './detached.js'
import { TARGET_SCRIPT } from './consts.local.js'
import { healthHelper } from './health.js'
import { spawnHelper } from './spawn.js'
import { checkReportHelper } from './tests/report.js'
import {
  TEST_PROBE_TICKET_FILE, TEST_STACK_DIR, TEST_STACK_FILES, TEST_STACK_MARKER, TEST_STACK_MAX_AGE, TEST_STACK_READY_WINDOW,
  TestStackError,
} from './stack/consts.js'
import {
  TEST_PROBE_SECRET_BYTES, TEST_STACK_EXIT_LOG_TAIL, TEST_STACK_ID_PATTERN, TEST_STACK_LIVE_PHASES, TEST_STACK_POLL_MS,
  TEST_STACK_PROVIDER_KEYS, TEST_STACK_RENEW_SHARE, TEST_STACK_TERM_MS, TEST_WORKER_HEALTH_PATH, TEST_WORKER_PART,
} from './stack/consts.local.js'
import { stackSecretUtils } from './stack/secrets.js'
import { STACK_TROUBLE_API, STACK_TROUBLE_LOG_BYTES } from './stack/trouble/consts.js'
import { makeStackTroubleUtils } from './stack/trouble.js'
import type { TestProbeTicket, TestStackHelper, TestStackPorts } from './stack/types.js'
import type { TestStackPhase, TestStackProcess, TestStackRecord, TestStackState } from './stack/types.local.js'
import type { TestModelEndpoint } from './types.js'

/**
 * The hermetic test stack of a tree, on any host: the one core a laptop's local executor (`makeTestStackHelper`) and a
 * slot's publisher run, each supplying its ports — the builds, the servers' environment, the queue store, the sign-in,
 * the relay, the integrity gate, the web server and where its stacks live between calls.
 *
 * It changes only what makes a stack hermetic: the ports (the plan's test block), the schema, the queue store, the temp
 * directory, the sign-in and the model. Each app's browser bundle bakes its backend address at build time, so the stack
 * builds its own copy for its web port while the preview keeps its own. A `down` (or the stack's maximum age) cancels a
 * bring-up at its next step, and everything started meanwhile is taken down too.
 */
export const makeTestStackSupervisor = (dir: string, ports: TestStackPorts): TestStackHelper => {
  const root = p.resolve(dir)
  const { log, terms } = ports
  const records = makeDetachedRecordUtils(log)
  const troubles = makeStackTroubleUtils({ root, readTail: records.readTail, log })
  const stacks = ports.registry.stacks
  const plan = targetPortsHelper.plan(ports.portOffset ?? 0)
  const webPort = plan.test.web.base
  const webs = [`http://localhost:${webPort}`, `http://127.0.0.1:${webPort}`]
  const maxAge = ports.maxAgeMs ?? TEST_STACK_MAX_AGE

  const refuse = (stackId: string, code: TestStackError, reason: string): TestStackAnswer =>
    ({ stackId, ready: false, error: `${code}: ${reason}` })

  const testApiPort = (app: SlotAppClaim): number => targetPortsHelper.appPorts(plan, app).testApi
  const stackDir = (stackId: string): string => p.join(root, TEST_STACK_DIR, stackId)
  const ownWeb = (record: TestStackRecord, app: SlotAppClaim): string => p.join(record.dir, TEST_STACK_FILES.web, app.name)
  const built = async (cwd: string): Promise<boolean> => await fsp.stat(p.join(cwd, TARGET_SCRIPT)).then(() => true, () => false)

  /** The `trouble` of an answer — left out when there is none. */
  const reported = (trouble: readonly TestStackTrouble[] | undefined): Pick<TestStackAnswer, 'trouble'> =>
    trouble != null && trouble.length > 0 ? { trouble: [...trouble] } : {}

  const secretsOf = (record: TestStackRecord): string[] =>
    [...record.secrets, ...[record.model?.key, record.secret].filter((value): value is string => value != null && value !== '')]

  /**
   * What the stack's servers reported so far: their logs while they run, and of a failed stack what stood in them
   * before its servers were stopped — a server says things of being stopped that are no trouble of the application.
   */
  const troubleOf = async (record: TestStackRecord): Promise<TestStackTrouble[]> => record.phase === 'failed'
    ? record.trouble ?? []
    : await troubles.read(record.processes.map(proc => ({
      part: proc.part === TEST_WORKER_PART ? proc.part : `${proc.part}${STACK_TROUBLE_API}`, file: proc.log,
    })), secretsOf(record))

  /** Everything of a stack that answers under a mount, the apps first. */
  const serversOf = (record: TestStackRecord): SlotAppClaim[] => [...record.apps, ...record.apis]

  const stateOf = (record: TestStackRecord): TestStackState => ({
    stackId: record.stackId,
    ai: record.ai,
    level: record.level,
    apps: record.apps.map(app => app.name),
    phase: record.phase,
    ...(record.error != null ? { error: record.error } : {}),
    ...(record.trouble != null ? reported(record.trouble) : {}),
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

  /** The ticket admits nothing past the stack's own life. Renamed into place: a server never reads half of one. */
  const writeTicket = async (record: TestStackRecord): Promise<TestProbeTicket> => {
    const ticket: TestProbeTicket = { secret: record.secret!, expiresAt: record.until }
    const next = `${record.ticket}.next`
    await fsp.writeFile(next, JSON.stringify(ticket), { mode: 0o600 })
    await fsp.rename(next, record.ticket)

    return ticket
  }

  /** The stack ends `maxAge` from now: one nobody takes down (its run's agent was redeployed) still does. */
  const arm = (record: TestStackRecord): void => {
    if (record.watchdog != null) clearTimeout(record.watchdog)
    record.until = Date.now() + maxAge
    record.watchdog = setTimeout(() => {
      record.cancelled = true
      void fail(record, `it outlived its maximum age (${Math.round(maxAge / 60_000)} min)`)
    }, maxAge)
    record.watchdog.unref?.()
  }

  /** A ready stack in use lives on, its ticket with it: a long run never loses the stack it tests on. */
  const used = async (record: TestStackRecord): Promise<void> => {
    if (record.phase !== 'ready' || record.secret == null) return
    if (record.until - Date.now() > maxAge * (1 - TEST_STACK_RENEW_SHARE)) return
    arm(record)
    await writeTicket(record).catch(error => { log.warn('A test stack ticket was not renewed', { stackId: record.stackId, error }) })
    // Taken down during the write: no ticket outlives its stack.
    if ((record.phase as TestStackPhase) !== 'ready') await fsp.rm(record.ticket, { force: true }).catch(() => undefined)
  }

  /**
   * Every process and whatever its group still holds (a server a crashed api left on a test port), the web server, the
   * sign-in, the ticket and the relay token — on every exit path.
   */
  const teardown = async (record: TestStackRecord): Promise<void> => {
    if (record.watchdog != null) clearTimeout(record.watchdog)
    record.watchdog = null
    await stopServers(record)
    if (record.server != null) {
      await record.server.close().catch(() => undefined)
      record.server = null
    }
    if (record.iam != null) {
      await record.iam.stop().catch(error => { log.warn('A test stack sign-in did not stop', { stackId: record.stackId, error }) })
      record.iam = null
    }
    await fsp.rm(record.ticket, { force: true }).catch(() => undefined)
    // The token dies with the stack (§3.6), once.
    if (record.relayed === true && record.released !== true && ports.relay.release != null) {
      record.released = true
      await ports.relay.release(record.stackId).catch(error => {
        log.warn('A test stack relay token was not released', { stackId: record.stackId, error })
      })
    }
  }

  /** What a previous process of this host left behind under this stack's marker. */
  const sweep = async (stackId: string): Promise<number> => await records.sweep([TARGET_SCRIPT, `${TEST_STACK_MARKER}${stackId}:`])

  /** A stack's whole folder — its web bundles, logs, ticket and state (D5). */
  const removeDir = async (stackId: string): Promise<void> => {
    await fsp.rm(stackDir(stackId), { recursive: true, force: true }).catch(error => {
      log.warn('A test stack folder was not removed', { stackId, error })
    })
  }

  /**
   * Tear the stack down, THEN say it failed: a caller that reads the error finds every process gone and the tree free
   * for another `up`. Every bring-up step that fails returns right after this, so the bring-up is over here too.
   */
  const fail = async (record: TestStackRecord, reason: string, code: TestStackError = TestStackError.Failed): Promise<void> => {
    if (record.phase === 'down' || record.phase === 'failed') return
    log.warn('Test stack failed', { stackId: record.stackId, reason: checkReportHelper.tail(reason, TEST_STACK_EXIT_LOG_TAIL) })
    record.trouble ??= await troubleOf(record)
    await teardown(record)
    // `down` may have come while the processes were being stopped.
    if ((record.phase as TestStackPhase) === 'down') return
    record.phase = 'failed'
    record.error = `${code}: ${reason}`
    record.active = false
    await persist(record)
  }

  /**
   * A bring-up that was cancelled: everything it started since the cancel's own teardown is taken down too (a process,
   * the web server, the sign-in, a ticket written after `down` removed it, the relay token handed over meanwhile), and
   * the stack ends `down` (or `failed`, when its maximum age cancelled it) — never left in a live phase that refuses
   * every later `up`.
   */
  const halt = async (record: TestStackRecord): Promise<void> => {
    await teardown(record)
    if (record.phase === 'down' || record.phase === 'failed') return
    record.phase = 'down'
    record.error = undefined
    await persist(record)
  }

  /** A process that exited, as a reason: its code and its log's tail, cut once the secrets are out — a cut through one leaves its rest. */
  const exitReason = async (record: TestStackRecord, proc: TestStackProcess): Promise<string> => {
    const text = stackSecretUtils.scrubOf(secretsOf(record))(await records.readTail(proc.log, STACK_TROUBLE_LOG_BYTES))

    return `${proc.part} exited (${proc.exitCode ?? 'signal'}) — its log ends:\n${checkReportHelper.tail(text, TEST_STACK_EXIT_LOG_TAIL).trim()}`
  }

  /**
   * Spawn one server of the stack — the integrity gate asked IMMEDIATELY before, as every other spawn out of the tree
   * is (the stack's builds ran long since its `up` was admitted); the refusal text, or `null` once it is spawned.
   */
  const start = async (
    record: TestStackRecord, part: string, cwd: string, port: number, healthPath: string, env: Record<string, string>
  ): Promise<string | null> => {
    const refused = await ports.integrity('Refused to start the test stack')
    if (refused != null) return refused
    const bootId = randomBytes(8).toString('hex')
    const logFile = p.join(record.dir, `${part}${TEST_STACK_FILES.logSuffix}`)
    // `bun dist/index.js <marker>` exactly like the preview's processes, so a leftover is recognized; the marker names
    // the stack and the part. Allow-listed: the host's own secrets never reach a server.
    const given = childEnvHelper.compose({ ...ports.childEnv?.(), ...env, BACKEND_BOOT_ID: bootId })
    for (const value of stackSecretUtils.of(given, record.secretNames)) record.secrets.add(value)
    const child = records.spawnLogged([TARGET_SCRIPT, `${TEST_STACK_MARKER}${record.stackId}:${part}`], {
      cwd, log: logFile, env: given,
    })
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

    return null
  }

  /** Spawn every server of the stack: each app's api, each api of its own, then the worker. Why it could not be done, or `null`. */
  const serve = async (record: TestStackRecord, env: Record<string, string>): Promise<{ reason: string, code?: TestStackError } | null> => {
    const identity = { stackId: record.stackId, level: record.level }
    for (const app of serversOf(record)) {
      const cwd = ports.apiDir(app)
      if (cwd == null || !await built(cwd)) return { reason: `the api of ${app.name} has no build output (${TARGET_SCRIPT})` }
      const base = await ports.apiEnv(app)
      const store = ports.valkeyEnv(identity, base)
      // A job against the stack reaches the worker through the store the first app's api uses.
      if (Object.keys(record.backend).length < 1) record.backend = store
      const refused = await start(record, app.name, cwd, testApiPort(app), appMapHelper.healthPath(app), {
        ...base, ...env, ...store, BACKEND_PORT: `${testApiPort(app)}`,
      })
      if (refused != null) return { reason: refused, code: TestStackError.Refused }
    }
    const worker = ports.workerDir()
    if (worker == null) return null
    if (!await built(worker)) return { reason: `the worker has no build output (${TARGET_SCRIPT})` }
    const base = await ports.workerEnv()
    const refused = await start(record, TEST_WORKER_PART, worker, plan.test.worker, TEST_WORKER_HEALTH_PATH, {
      ...base, ...env, ...ports.valkeyEnv(identity, base), BACKEND_PORT: `${plan.test.worker}`,
    })

    return refused != null ? { reason: refused, code: TestStackError.Refused } : null
  }

  const stopServers = async (record: TestStackRecord): Promise<void> => {
    await Promise.all(record.processes.map(async proc => {
      // A leader still running is killed by its pid; an exited one's pid may be another's by now: its group only.
      if (!proc.exited) await records.killGroup(proc.pid, { term: TEST_STACK_TERM_MS })
      records.reapGroup(proc.pid)
    }))
  }

  /**
   * The copy's schema emptied, with its servers stopped: they create every table again when they start. Whether it was —
   * a host that may not empty it, or could not, leaves the failure as it is.
   */
  const empty = async (record: TestStackRecord, reason: string): Promise<boolean> => {
    if (ports.resetData == null) return false
    await stopServers(record)
    record.processes = []
    const schema = slotDatabaseHelper.testSchemaOf(record.level)
    try {
      await ports.resetData({ stackId: record.stackId, level: record.level }, schema)
    } catch (error) {
      log.warn('The data of a test stack was not emptied', { stackId: record.stackId, schema, error })

      return false
    }
    log.info('A test stack did not start on the data an earlier one left: emptied, and started again', {
      stackId: record.stackId, schema, reason: checkReportHelper.tail(reason, TEST_STACK_EXIT_LOG_TAIL),
    })

    return true
  }

  /** The variables every server of the stack runs with, over its own environment and beside its port. */
  const serverEnv = (record: TestStackRecord, model: TestModelEndpoint): Record<string, string> => ({
    BACKEND_HOST: 'localhost',
    FRONTEND_HOST: 'localhost',
    FRONTEND_PORT: `${webPort}`,
    WORKER_PORT: `${plan.test.worker}`,
    DATABASE_SCHEMA: slotDatabaseHelper.testSchemaOf(record.level),
    HTTP_ERROR_EXPOSURE: 'development',
    // The stack speaks plain HTTP on localhost: the api builds its URLs (the sign-in redirect) as `http://`.
    APP_UNSECURE: 'true',
    TMPDIR: p.dirname(record.ticket),
    ...(record.iam?.env ?? {}),
    ...(record.ai === 'proxied' ? Object.fromEntries(TEST_STACK_PROVIDER_KEYS.map(name => [name, ''])) : {}),
    [TestEnv.ModelUrl]: model.url,
    [TestEnv.ModelKey]: model.key,
    // What the application reads to stay inside the stack (a bot connection on the mock transport).
    [TestEnv.Stack]: TEST_STACK_ON,
  })

  /** What each app's browser bundle is built with: the stack's web port, behind which its api answers. */
  const webEnv = (): Record<string, string> => ({
    BACKEND_HOST: 'localhost',
    BACKEND_PORT: `${webPort}`,
    FRONTEND_PORT: `${webPort}`,
    APP_UNSECURE: 'true',
    APP_PUBLIC_ORIGIN: webs[0],
  })

  const bringUp = async (record: TestStackRecord): Promise<void> => {
    const model = record.ai === 'scripted'
      ? { url: `http://127.0.0.1:${plan.test.model}/v1`, key: `scripted-${record.stackId}` }
      : await ports.relay.take(record.stackId, record.args)
    // Marked once the token exists: a `down` that came while the relay answered released nothing, and the cancel check
    // right below gives the token back.
    record.relayed = record.ai === 'proxied'
    record.model = model
    if (record.cancelled) return await halt(record)

    const serverBuilt = await ports.buildServer(serversOf(record).map(app => app.name))
    if (serverBuilt != null) return await fail(record, `the build failed:\n${serverBuilt}`)
    // The browser bundles are the stack's unless its caller said no browser opens it (`web: false`, a server-side test
    // call): then the servers run alone, and the web port answers each app's api by its mount and serves no page.
    for (const app of record.web ? record.apps : []) {
      if (record.cancelled) return await halt(record)
      const error = await ports.buildWeb(app, webEnv(), ownWeb(record, app))
      if (error != null) return await fail(record, `the web build of ${app.name} failed:\n${error}`)
    }
    if (record.cancelled) return await halt(record)

    await fsp.mkdir(p.dirname(record.ticket), { recursive: true })
    record.secret = randomBytes(TEST_PROBE_SECRET_BYTES).toString('hex')
    const ticket = await writeTicket(record)
    // A `down` during the write: its teardown ran before the ticket landed, and the phase stays `down`.
    if (record.cancelled) return await halt(record)
    record.phase = 'starting'
    await persist(record)

    const worker = ports.workerDir()
    const bound = [
      ...serversOf(record).map(testApiPort), ...(worker != null ? [plan.test.worker] : []), webPort,
      ...(ports.iam != null ? [plan.test.iam] : []),
    ]
    for (const port of bound) {
      if (!await spawnHelper.waitForPortFree(port, 1_000) && !await spawnHelper.reclaimPort(port, TEST_STACK_MARKER)) {
        return await fail(record, `port ${port} is in use by a process this ${terms.host} did not start`)
      }
    }

    if (ports.iam != null) {
      record.iam = await ports.iam.open({
        stackId: record.stackId, port: plan.test.iam, webs, apps: record.apps, tmp: p.dirname(record.ticket), ticket,
        args: record.args,
      })
    }
    if (record.cancelled) return await halt(record)

    record.secretNames = await ports.secretNames?.() ?? []
    const env = serverEnv(record, model)
    const stopped = await serve(record, env)
    if (stopped != null) return await fail(record, stopped.reason, stopped.code)
    if (record.cancelled) return await halt(record)

    const createServer = await ports.server()
    if (createServer == null) return await fail(record, 'the local server could not be loaded')
    const [first] = record.apps
    // Always the apps: the server itself decides whether they are routed by mount.
    const server = createServer(() => ownWeb(record, first), {
      apiPort: testApiPort(first),
      apps: [
        ...record.apps.map(app => ({
          name: app.name, mount: app.mount, apiPort: testApiPort(app), webDir: () => ownWeb(record, app),
        })),
        ...record.apis.map(api => ({ name: api.name, mount: api.mount, apiPort: testApiPort(api) })),
      ],
    })
    await server.listen(webPort)
    record.server = server
    await persist(record)

    const windowMs = ports.readyWindowMs ?? TEST_STACK_READY_WINDOW
    let deadline = Date.now() + windowMs
    let emptied = false
    for (;;) {
      if (record.cancelled) return await halt(record)
      const exited = record.processes.find(proc => proc.exited)
      const readings = exited != null ? [] : await Promise.all(record.processes.map(async proc =>
        await healthHelper.readTargetHealth(proc.port, proc.bootId, 2_000, { path: proc.healthPath })))
      const terminal = readings.findIndex(reading => reading.terminal)
      const ended = exited != null ? await exitReason(record, exited)
        : terminal >= 0 ? `${record.processes[terminal].part}: ${readings[terminal].reason}` : null
      if (ended != null) {
        // What an earlier start left in the copy's data does not fit the application of now. It is nobody's data.
        if (emptied || !slotDatabaseHelper.refusedBy(ended) || !await empty(record, ended)) return await fail(record, ended)
        emptied = true
        if (record.cancelled) return await halt(record)
        const again = await serve(record, env)
        if (again != null) return await fail(record, again.reason, again.code)
        await persist(record)
        deadline = Date.now() + windowMs
        continue
      }
      if (readings.every(reading => reading.ready)) break
      if (Date.now() > deadline) {
        const waiting = readings.map((reading, at) => reading.ready ? null : `${record.processes[at].part}: ${reading.reason}`)
          .filter(Boolean).join('; ')

        return await fail(record, `not ready within ${Math.round(windowMs / 1000)} s — ${waiting}`)
      }
      await spawnHelper.delay(TEST_STACK_POLL_MS)
    }
    if (record.cancelled) return await halt(record)

    record.stack = {
      stackId: record.stackId,
      ai: record.ai,
      apps: serversOf(record).map(app => ({
        name: app.name,
        webUrl: `${webs[0]}/${app.mount === '' || record.apis.includes(app) ? '' : `${app.mount}/`}`,
        apiUrl: `http://localhost:${testApiPort(app)}/${appMapHelper.apiBase(app)}`,
      })),
    }
    record.phase = 'ready'
    log.info('Test stack ready', { stackId: record.stackId, web: webPort })
    await persist(record)
  }

  const up: TestStackHelper['up'] = async args => {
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
    const all = ports.apps()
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

    const existing = stacks.get(root)
    if (existing != null && (TEST_STACK_LIVE_PHASES.has(existing.phase) || existing.active)) {
      return refuse(existing.stackId, TestStackError.Busy, existing.active && !TEST_STACK_LIVE_PHASES.has(existing.phase)
        ? `stack ${existing.stackId} is still winding down in ${terms.place} — try again in a moment`
        : `stack ${existing.stackId} is ${existing.phase} in ${terms.place} — bring it down first`)
    }
    if (args.ai === 'proxied' && !ports.relay.offers(args)) {
      return refuse('', TestStackError.Unavailable, `a proxied stack needs the per-run model relay, and this ${terms.host} has none`)
    }

    const record: TestStackRecord = {
      stackId,
      root,
      ai: args.ai as TestAiMode,
      level,
      web: args.web !== false,
      // The app a run is about first: the stack's first app is the one a test that names none reaches.
      apps: lead == null ? chosen : [...chosen.filter(app => app.name === lead), ...chosen.filter(app => app.name !== lead)],
      apis: (ports.apis?.() ?? []).filter(api => !all.some(app => app.name === api.name)),
      args,
      phase: 'building',
      processes: [],
      server: null,
      iam: null,
      dir: stackDir(stackId),
      ticket: p.join(stackDir(stackId), TEST_STACK_FILES.tmp, TEST_PROBE_TICKET_FILE),
      startedAt: new Date().toISOString(),
      cancelled: false,
      active: true,
      persisting: Promise.resolve(),
      backend: {},
      watchdog: null,
      until: Date.now() + maxAge,
      secretNames: [],
      secrets: new Set(),
    }
    // Claimed before the first await: a second `up` of this tree is refused as busy from here on.
    stacks.set(root, record)
    const unclaim = (): void => {
      if (stacks.get(root) !== record) return
      if (existing != null) stacks.set(root, existing)
      else stacks.delete(root)
    }
    // The stack's web server is the host's to provide: a runtime that does not carry one has no stack.
    if (await ports.server() == null) {
      unclaim()

      return refuse('', TestStackError.Unavailable, 'this runtime carries no test stack server (@owlmeans/viable-sdk)')
    }
    const refused = await ports.integrity('Refused to bring the test stack up')
    if (refused != null) {
      unclaim()

      return refuse('', TestStackError.Refused, refused)
    }
    // The folders of earlier stacks (each with its own web bundles): the newest kept, a live one never touched (D5).
    await records.prune(p.join(root, TEST_STACK_DIR), ports.keep - 1, {
      idOf: name => TEST_STACK_ID_PATTERN.test(name) ? name : null,
      exclude: new Set(existing != null ? [stackId, existing.stackId] : [stackId]),
    })
    arm(record)
    await persist(record)
    log.info('Test stack coming up', { stackId, ai: record.ai, apps: record.apps.map(app => app.name) })
    void bringUp(record)
      .catch(async error => await fail(record, String(error)))
      .finally(async () => {
        record.active = false
        // Taken down while it came up: a web build may have written its folder again after `down` removed it.
        if (record.phase === 'down') await removeDir(record.stackId)
      })

    return { stackId, started: true, ready: false }
  }

  const validRef = (ref: TestStackRef | undefined): string | null => records.idOf(ref?.stackId, TEST_STACK_ID_PATTERN)

  const status: TestStackHelper['status'] = async ref => {
    const stackId = validRef(ref)
    if (stackId == null) return refuse(String(ref?.stackId ?? ''), TestStackError.Invalid, 'not a stack id')
    const record = stacks.get(root)
    if (record?.stackId === stackId) {
      if (record.phase === 'ready') {
        const exited = record.processes.find(proc => proc.exited)
        if (exited != null) await fail(record, await exitReason(record, exited))
        await used(record)
      }
      // A stack coming up is asked every few seconds, and nothing has used it yet: its logs are left alone until it is up.
      const settled = record.phase === 'ready' || record.phase === 'failed'

      return { ...answerOf(record), ...(settled ? reported(await troubleOf(record)) : {}) }
    }

    const state = await readState(stackId)
    if (state == null) return refuse(stackId, TestStackError.Unknown, `no stack ${stackId} in ${terms.place}`)
    if (TEST_STACK_LIVE_PHASES.has(state.phase)) {
      return refuse(stackId, TestStackError.Unknown, `stack ${stackId} was started by a process that is gone — bring it down and up again`)
    }

    return { stackId, ready: false, ...(state.error != null ? { error: state.error } : {}), ...reported(state.trouble) }
  }

  const down: TestStackHelper['down'] = async ref => {
    const stackId = validRef(ref)
    if (stackId == null) return refuse(String(ref?.stackId ?? ''), TestStackError.Invalid, 'not a stack id')
    const record = stacks.get(root)
    const held = record?.stackId === stackId
    let trouble: TestStackTrouble[] = []
    if (held) {
      // Kept in memory while its bring-up winds down: `up` stays refused until no build writes the tree.
      record.cancelled = true
      trouble = await troubleOf(record)
      await teardown(record)
      record.phase = 'down'
      record.error = undefined
      await record.persisting
      log.info('Test stack down', { stackId })
    }
    const swept = await sweep(stackId)
    const state = held ? null : await readState(stackId)
    // Nothing of a stack outlives its down: its folder holds a web bundle per app (D5).
    await removeDir(stackId)
    if (!held && state == null && swept < 1) return refuse(stackId, TestStackError.Unknown, `no stack ${stackId} in ${terms.place}`)

    return { stackId, ready: false, ...reported(held ? trouble : state?.trouble) }
  }

  /** The stack of this tree when it is `stackId` and ready; the refusal text otherwise. */
  const ready = async (stackId: string): Promise<TestStackRecord | string> => {
    const record = stacks.get(root)
    if (record == null || record.stackId !== stackId) return `${TestStackError.Unknown}: no stack ${stackId} is up in ${terms.place}`
    const exited = record.processes.find(proc => proc.exited)
    if (record.phase === 'ready' && exited != null) await fail(record, await exitReason(record, exited))
    if (record.phase !== 'ready' || record.stack == null || record.model == null) {
      return record.error ?? `${TestStackError.Unavailable}: stack ${stackId} is not ready (${record.phase})`
    }
    await used(record)

    return record
  }

  const envOf: TestStackHelper['envOf'] = async stackId => {
    const record = await ready(stackId)
    if (typeof record === 'string') return record

    return {
      ai: record.ai,
      level: record.level,
      env: {
        [TestEnv.ModelUrl]: record.model!.url,
        [TestEnv.ModelKey]: record.model!.key,
        [TestEnv.Apps]: JSON.stringify(record.stack!.apps),
        [TestEnv.ProbeTicket]: record.ticket,
        [TestEnv.DbSchema]: `test_${record.level}`,
        [TestEnv.Stack]: TEST_STACK_ON,
        ...(record.iam?.identities != null ? { [TestEnv.Identities]: record.iam.identities } : {}),
        ...(record.iam?.jobEnv ?? {}),
      },
      backend: { ...record.backend },
    }
  }

  const personaCookies: TestStackHelper['personaCookies'] = async (stackId, persona) => {
    const record = await ready(stackId)
    if (typeof record === 'string' || record.iam == null) return null

    return record.iam.cookies(persona)
  }

  const building: TestStackHelper['building'] = () => {
    const record = stacks.get(root)

    return record != null && record.active && record.phase === 'building' ? record.stackId : null
  }

  return { up, status, down, envOf, personaCookies, building }
}
