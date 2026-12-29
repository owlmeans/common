import { randomBytes } from 'node:crypto'
import fsp from 'node:fs/promises'
import p from 'node:path'

import {
  TEST_AI_MODES, TEST_IDENTITIES_FILE, TEST_STACK_ON, TestEnv, TestLevel, appMapHelper,
  type SlotAppClaim, type TestAiMode, type TestStackAnswer, type TestStackRef,
} from '@owlmeans/viable-common'

import { childEnvHelper } from './child-env.js'
import { makeDetachedRecordUtils } from './detached.js'
import { PORT_SHIFTS, TARGET_SCRIPT } from './consts.local.js'
import { healthHelper } from './health.js'
import { spawnHelper } from './spawn.js'
import { checkReportHelper } from './tests/report.js'
import { makeTestStackAddress } from './stack/address.js'
import {
  TEST_PROBE_TICKET_FILE, TEST_STACK_DIR, TEST_STACK_FILES, TEST_STACK_MARKER, TEST_STACK_MAX_AGE, TEST_STACK_READY_WINDOW,
  TestStackError,
} from './stack/consts.js'
import {
  TEST_PROBE_SECRET_BYTES, TEST_STACK_EXIT_LOG_TAIL, TEST_STACK_ID_PATTERN, TEST_STACK_LIVE_PHASES, TEST_STACK_POLL_MS,
  TEST_STACK_PROVIDER_KEYS, TEST_STACK_RENEW_SHARE, TEST_STACK_TERM_MS, TEST_WORKER_HEALTH_PATH, TEST_WORKER_PART,
} from './stack/consts.local.js'
import type { TestProbeTicket, TestStackHelper, TestStackPorts } from './stack/types.js'
import type { TestStackAddress, TestStackPhase, TestStackProcess, TestStackRecord, TestStackState } from './stack/types.local.js'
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
  const stacks = ports.registry.stacks
  const offset = ports.portOffset ?? 0
  const maxAge = ports.maxAgeMs ?? TEST_STACK_MAX_AGE

  const refuse = (stackId: string, code: TestStackError, reason: string): TestStackAnswer =>
    ({ stackId, ready: false, error: `${code}: ${reason}` })

  const stackDir = (stackId: string): string => p.join(root, TEST_STACK_DIR, stackId)
  const identitiesOf = (record: TestStackRecord): string => p.join(p.dirname(record.ticket), TEST_IDENTITIES_FILE)
  const ownWeb = (record: TestStackRecord, app: SlotAppClaim): string => p.join(record.dir, TEST_STACK_FILES.web, app.name)
  const built = async (cwd: string): Promise<boolean> => await fsp.stat(p.join(cwd, TARGET_SCRIPT)).then(() => true, () => false)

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
    await Promise.all(record.processes.map(async proc => {
      // A leader still running is killed by its pid; an exited one's pid may be another's by now: its group only.
      if (!proc.exited) await records.killGroup(proc.pid, { term: TEST_STACK_TERM_MS })
      records.reapGroup(proc.pid)
    }))
    if (record.server != null) {
      await record.server.close().catch(() => undefined)
      record.server = null
    }
    if (record.iam != null) {
      await record.iam.stop().catch(error => { log.warn('A test stack sign-in did not stop', { stackId: record.stackId, error }) })
      record.iam = null
    }
    await Promise.all([record.ticket, identitiesOf(record)].map(async file => { await fsp.rm(file, { force: true }).catch(() => undefined) }))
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

  /** A process that exited, as a reason: its code and its log's tail. */
  const exitReason = async (proc: TestStackProcess): Promise<string> => {
    const text = await records.readTail(proc.log, TEST_STACK_EXIT_LOG_TAIL)

    return `${proc.part} exited (${proc.exitCode ?? 'signal'}) — its log ends:\n${text.trim()}`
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
    const child = records.spawnLogged([TARGET_SCRIPT, `${TEST_STACK_MARKER}${record.stackId}:${part}`], {
      cwd, log: logFile, env: childEnvHelper.compose({ ...ports.childEnv?.(), ...env, BACKEND_BOOT_ID: bootId }),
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

  /** The variables every server of the stack runs with, over its own environment and beside its port. */
  const serverEnv = (record: TestStackRecord, model: TestModelEndpoint): Record<string, string> => ({
    BACKEND_HOST: 'localhost',
    FRONTEND_HOST: 'localhost',
    FRONTEND_PORT: `${record.at.web}`,
    WORKER_PORT: `${record.at.worker}`,
    DATABASE_SCHEMA: `test_${record.level}`,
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
  const webEnv = ({ at }: TestStackRecord): Record<string, string> => ({
    BACKEND_HOST: 'localhost',
    BACKEND_PORT: `${at.web}`,
    FRONTEND_PORT: `${at.web}`,
    APP_UNSECURE: 'true',
    APP_PUBLIC_ORIGIN: at.origins[0],
  })

  const bound = ({ apps }: TestStackRecord, at: TestStackAddress): number[] => [
    ...apps.map(at.api), ...(ports.workerDir() != null ? [at.worker] : []), at.web, ...(ports.iam != null ? [at.iam] : []),
  ]

  /** The first of these ports somebody else holds; a left-over server of this tree's stacks is ended and does not count. */
  const takenOf = async (record: TestStackRecord, at: TestStackAddress): Promise<number | null> => {
    for (const port of bound(record, at)) {
      if (!await spawnHelper.waitForPortFree(port, 1_000) && !await spawnHelper.reclaimPort(port, TEST_STACK_MARKER, root)) return port
    }

    return null
  }

  /** Settled before anything is built, since a browser bundle carries its port: the stack moves away from a machine's own service. */
  const settle = async (record: TestStackRecord): Promise<string | null> => {
    const taken: number[] = []
    for (const shift of PORT_SHIFTS) {
      const at = makeTestStackAddress(offset + shift)
      const port = await takenOf(record, at)
      if (port == null) {
        record.at = at
        if (taken.length > 0) log.info('Test stack moved to other ports', { stackId: record.stackId, taken, web: at.web })

        return null
      }
      taken.push(port)
    }

    return `the ports ${taken.join(', ')} are in use by processes this ${terms.host} did not start`
  }

  const bringUp = async (record: TestStackRecord): Promise<void> => {
    const crowded = await settle(record)
    if (crowded != null) return await fail(record, crowded)
    if (record.cancelled) return await halt(record)
    const { at } = record
    const model = record.ai === 'scripted'
      ? { url: `http://127.0.0.1:${at.model}/v1`, key: `scripted-${record.stackId}` }
      : await ports.relay.take(record.stackId, record.args)
    // Marked once the token exists: a `down` that came while the relay answered released nothing, and the cancel check
    // right below gives the token back.
    record.relayed = record.ai === 'proxied'
    record.model = model
    if (record.cancelled) return await halt(record)

    const serverBuilt = await ports.buildServer(record.apps.map(app => app.name))
    if (serverBuilt != null) return await fail(record, `the build failed:\n${serverBuilt}`)
    // The browser bundles are the stack's unless its caller said no browser opens it (`web: false`, a server-side test
    // call): then the servers run alone, and the web port answers each app's api by its mount and serves no page.
    for (const app of record.web ? record.apps : []) {
      if (record.cancelled) return await halt(record)
      const error = await ports.buildWeb(app, webEnv(record), ownWeb(record, app))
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
    // Asked again: the builds took their time.
    const taken = await takenOf(record, at)
    if (taken != null) return await fail(record, `port ${taken} is in use by a process this ${terms.host} did not start`)

    if (ports.iam != null) {
      const iam = await ports.iam.open({
        stackId: record.stackId, port: at.iam, webs: at.origins, apps: record.apps, tmp: p.dirname(record.ticket), ticket,
        args: record.args,
      })
      // Beside the ticket whatever host keeps them: whoever knows the stack's id finds both.
      record.iam = iam
      const [kept, beside] = [iam?.identities, identitiesOf(record)]
      if (kept != null && p.resolve(kept) !== beside) await fsp.copyFile(kept, beside)
    }
    if (record.cancelled) return await halt(record)

    const env = serverEnv(record, model)
    const identity = { stackId: record.stackId, level: record.level }
    for (const app of record.apps) {
      const cwd = ports.apiDir(app)
      if (cwd == null || !await built(cwd)) return await fail(record, `the api of ${app.name} has no build output (${TARGET_SCRIPT})`)
      const base = await ports.apiEnv(app)
      const store = ports.valkeyEnv(identity, base)
      // A job against the stack reaches the worker through the store the first app's api uses.
      if (Object.keys(record.backend).length < 1) record.backend = store
      const refused = await start(record, app.name, cwd, at.api(app), appMapHelper.healthPath(app), {
        ...base, ...env, ...store, BACKEND_PORT: `${at.api(app)}`,
      })
      if (refused != null) return await fail(record, refused, TestStackError.Refused)
    }
    if (worker != null) {
      if (!await built(worker)) return await fail(record, `the worker has no build output (${TARGET_SCRIPT})`)
      const base = await ports.workerEnv()
      const refused = await start(record, TEST_WORKER_PART, worker, at.worker, TEST_WORKER_HEALTH_PATH, {
        ...base, ...env, ...ports.valkeyEnv(identity, base), BACKEND_PORT: `${at.worker}`,
      })
      if (refused != null) return await fail(record, refused, TestStackError.Refused)
    }
    if (record.cancelled) return await halt(record)

    const createServer = await ports.server()
    if (createServer == null) return await fail(record, 'the local server could not be loaded')
    const [first] = record.apps
    // Always the apps: the server itself decides whether they are routed by mount.
    const server = createServer(() => ownWeb(record, first), {
      apiPort: at.api(first),
      apps: record.apps.map(app => ({
        name: app.name, mount: app.mount, apiPort: at.api(app), webDir: () => ownWeb(record, app),
      })),
    })
    await server.listen(at.web)
    record.server = server
    await persist(record)

    const windowMs = ports.readyWindowMs ?? TEST_STACK_READY_WINDOW
    const deadline = Date.now() + windowMs
    for (;;) {
      if (record.cancelled) return await halt(record)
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
    if (record.cancelled) return await halt(record)

    record.stack = {
      stackId: record.stackId,
      ai: record.ai,
      apps: record.apps.map(app => ({
        name: app.name,
        webUrl: `${at.origins[0]}/${app.mount === '' ? '' : `${app.mount}/`}`,
        apiUrl: `http://localhost:${at.api(app)}/${appMapHelper.apiBase(app)}`,
      })),
    }
    record.phase = 'ready'
    log.info('Test stack ready', { stackId: record.stackId, web: at.web })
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
      at: makeTestStackAddress(offset),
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
        if (exited != null) await fail(record, await exitReason(exited))
        await used(record)
      }

      return answerOf(record)
    }

    const state = await readState(stackId)
    if (state == null) return refuse(stackId, TestStackError.Unknown, `no stack ${stackId} in ${terms.place}`)
    if (TEST_STACK_LIVE_PHASES.has(state.phase)) {
      return refuse(stackId, TestStackError.Unknown, `stack ${stackId} was started by a process that is gone — bring it down and up again`)
    }

    return { stackId, ready: false, ...(state.error != null ? { error: state.error } : {}) }
  }

  const down: TestStackHelper['down'] = async ref => {
    const stackId = validRef(ref)
    if (stackId == null) return refuse(String(ref?.stackId ?? ''), TestStackError.Invalid, 'not a stack id')
    const record = stacks.get(root)
    const held = record?.stackId === stackId
    if (held) {
      // Kept in memory while its bring-up winds down: `up` stays refused until no build writes the tree.
      record.cancelled = true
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

    return { stackId, ready: false }
  }

  /** The stack of this tree when it is `stackId` and ready; the refusal text otherwise. */
  const ready = async (stackId: string): Promise<TestStackRecord | string> => {
    const record = stacks.get(root)
    if (record == null || record.stackId !== stackId) return `${TestStackError.Unknown}: no stack ${stackId} is up in ${terms.place}`
    const exited = record.processes.find(proc => proc.exited)
    if (record.phase === 'ready' && exited != null) await fail(record, await exitReason(exited))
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
