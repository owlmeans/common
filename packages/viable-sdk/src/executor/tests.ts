import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import p from 'node:path'

import {
  CheckJobKind, TARGET_DIAG_SCRIPT_NAME, TEST_ENV_TABLE, TestEnv, TestLevel,
  reportBoundHelper, targetPortsHelper, testCommandHelper,
  type CheckJobAnswer, type CheckJobRef, type CheckJobStartPlan, type TestAiMode,
} from '@owlmeans/viable-common'

import { childEnvHelper } from './child-env.js'
import { makeDetachedRecordUtils } from './detached.js'
import { spawnHelper } from './spawn.js'
import {
  CHECK_JOB_DIR, CHECK_JOB_FILES, CHECK_JOB_MARKER, CHECK_JOB_SETTLE_MS, CheckJobError, DIAG_JOB_DIR, TEST_CASE_TIMEOUT_MS, TEST_CHROMIUM_ARGS,
  TEST_KIT_PRELOAD,
} from './tests/consts.js'
import { checkJobBoundHelper } from './tests/bound.js'
import { CHECK_JOB_ID_PATTERN, CHECK_JOB_LOG_READ, CHECK_JOB_TIMER_MAX, DIAG_JOB_FILE_ID } from './tests/consts.local.js'
import { checkReportHelper } from './tests/report.js'
import type { CheckJobHelper, CheckJobPorts } from './tests/types.js'
import type { CheckJobPaths, CheckJobRecord, CheckJobState } from './tests/types.local.js'
import type { TestModelEndpoint } from './types.js'

/**
 * The check jobs of a tree, on any host — `bun test` for a level, `bun run viable:diag` for diagnostics — composed
 * here from viable-common's `testCommandHelper` and never read from the target's scripts: the one core a laptop's
 * local executor (`makeCheckJobHelper`) and a slot's publisher run, each supplying its ports.
 *
 * A job runs detached in its own process group with its output in a file, so it survives the call that started it and
 * a stop takes everything it started down at once; a timer kills it at its deadline, and a job whose deadline passed
 * while no process watched it is killed by the next one that looks. Its final answer is written beside its files, so a
 * status read after a restart still has it. Its environment is an allow-list (`childEnvHelper.compose`): the host's
 * own secrets never reach it.
 */
export const makeCheckJobSupervisor = (dir: string, ports: CheckJobPorts): CheckJobHelper => {
  const root = p.resolve(dir)
  const { log, terms } = ports
  const records = makeDetachedRecordUtils(log)
  const jobs = ports.registry.jobs
  const plan = targetPortsHelper.plan(ports.portOffset ?? 0)

  const keyOf = (jobId: string): string => `${root}#${jobId}`
  const refuse = (jobId: string, code: CheckJobError, reason: string): CheckJobAnswer =>
    ({ jobId, running: false, error: `${code}: ${reason}` })

  const pathsOf = (jobId: string): CheckJobPaths => {
    if (jobId.startsWith(`${CheckJobKind.Diagnostics}-`)) {
      return {
        dir: p.join(root, DIAG_JOB_DIR),
        log: p.join(root, DIAG_JOB_DIR, `${jobId}.log`),
        state: p.join(root, DIAG_JOB_DIR, `${jobId}.job.json`),
        logRef: `${DIAG_JOB_DIR}/${jobId}.log`,
        outRef: `${DIAG_JOB_DIR}/${jobId}.json`,
      }
    }
    const dirRef = `${CHECK_JOB_DIR}/${jobId}`

    return {
      dir: p.join(root, dirRef),
      log: p.join(root, dirRef, CHECK_JOB_FILES.log),
      state: p.join(root, dirRef, CHECK_JOB_FILES.state),
      logRef: `${dirRef}/${CHECK_JOB_FILES.log}`,
      junitRef: `${dirRef}/${CHECK_JOB_FILES.junit}`,
      reportRef: `${dirRef}/${CHECK_JOB_FILES.report}`,
      artifacts: p.join(root, dirRef, CHECK_JOB_FILES.artifacts),
    }
  }

  /** The tail of a job's log — a runaway log is never read whole. */
  const readTail = async (file: string): Promise<string> => await records.readTail(file, CHECK_JOB_LOG_READ)

  const stateOf = (record: CheckJobRecord): CheckJobState => ({
    jobId: record.jobId,
    kind: record.kind,
    ...(record.level != null ? { level: record.level } : {}),
    ...(record.app != null ? { app: record.app } : {}),
    ...(record.pid != null ? { pid: record.pid } : {}),
    startedAt: record.startedAt,
    deadlineAt: record.deadlineAt,
    ...(record.answer != null ? { answer: record.answer } : {}),
  })

  /** The record's state, written after every earlier write of it. */
  const persist = async (record: CheckJobRecord): Promise<void> => await records.persist(record, record.paths.state, stateOf(record))

  const readState = async (jobId: string): Promise<CheckJobState | null> => await records.read<CheckJobState>(pathsOf(jobId).state)

  /** The job's processes found by its marker — after a restart the only handle left — killed by group. */
  const sweep = async (jobId: string): Promise<number> => await records.sweep(`${CHECK_JOB_MARKER}${jobId}`)

  const finishTests = async (record: CheckJobRecord, exitCode: number | null): Promise<CheckJobAnswer> => {
    const { paths } = record
    const junit = await fsp.readFile(p.join(root, paths.junitRef!), 'utf8').catch(() => null)
    const text = await readTail(paths.log)
    const sidecar = await fsp.readFile(p.join(paths.artifacts!, CHECK_JOB_FILES.sidecar), 'utf8')
      .then(content => JSON.parse(content) as unknown).catch(() => undefined)
    const report = checkReportHelper.compose({
      runId: record.jobId,
      level: record.level!,
      ...(record.app != null ? { app: record.app } : {}),
      junit,
      log: text,
      exitCode,
      stopped: record.stopped,
      timedOut: record.timedOut,
      sidecar,
      root,
      logPath: paths.logRef,
    })
    await fsp.writeFile(p.join(root, paths.reportRef!), JSON.stringify(report, null, 2))

    return {
      jobId: record.jobId,
      running: false,
      done: true,
      ...(exitCode != null ? { exitCode } : {}),
      ...(record.timedOut ? { timedOut: true } : {}),
      summary: reportBoundHelper.summary(report, paths.reportRef!),
      reportRef: paths.reportRef!,
      logTail: checkReportHelper.tail(text),
    }
  }

  const finishDiagnostics = async (record: CheckJobRecord, exitCode: number | null): Promise<CheckJobAnswer> => {
    const { paths } = record
    const written = await fsp.stat(p.join(root, paths.outRef!)).then(stat => stat.isFile()).catch(() => false)
    const text = await readTail(paths.log)
    const why = record.stopped ? 'it was stopped' : record.timedOut ? 'it passed its deadline' : `exit ${exitCode ?? 'by a signal'}`

    return {
      jobId: record.jobId,
      running: false,
      done: true,
      ...(exitCode != null ? { exitCode } : {}),
      ...(record.timedOut ? { timedOut: true } : {}),
      ...(written
        ? { reportRef: paths.outRef! }
        : { error: `${CheckJobError.Failed}: the ${TARGET_DIAG_SCRIPT_NAME} script wrote no output (${why})` }),
      logTail: checkReportHelper.tail(text),
    }
  }

  /** The host's `release` for a relay token this job asked for; a failure is logged, never thrown. */
  const releaseRelay = async (scope: string): Promise<void> => {
    await ports.relay.release?.(scope).catch(error => {
      log.warn('A check job relay token was not released', { jobId: scope, error })
    })
  }

  const finish = async (record: CheckJobRecord, exitCode: number | null): Promise<void> => {
    if (record.finishing) return
    record.finishing = true
    if (record.timer != null) clearTimeout(record.timer)
    // Whatever the job's group still holds after its leader ended — a server a test left running.
    records.reapGroup(record.pid)
    let answer: CheckJobAnswer
    try {
      answer = record.kind === CheckJobKind.Diagnostics
        ? await finishDiagnostics(record, exitCode)
        : await finishTests(record, exitCode)
    } catch (error) {
      answer = {
        jobId: record.jobId, running: false, done: true, ...(exitCode != null ? { exitCode } : {}),
        error: `${CheckJobError.Failed}: the job's report could not be written: ${String(error)}`,
      }
    }
    record.answer = answer
    record.child = null
    await persist(record)
    // The relay token was the job's own (no stack held it): it dies with the job.
    if (record.relayed === true) await releaseRelay(record.jobId)
    log.info('Check job ended', { jobId: record.jobId, status: answer.summary?.status ?? (answer.error != null ? 'failed' : 'done') })
    record.settle(answer)
    // The state file holds the final answer from here on; memory keeps only what is running.
    jobs.delete(keyOf(record.jobId))
  }

  const launch = async (record: CheckJobRecord, argv: string[], env: Record<string, string>): Promise<CheckJobAnswer> => {
    let child
    try {
      // No shell: the arguments are composed here, a `-t` pattern included, and reach bun verbatim.
      child = records.spawnLogged(argv, { cwd: root, env, log: record.paths.log })
    } catch (error) {
      // Never spawned, so no exit will release the job's own relay token.
      if (record.relayed === true) await releaseRelay(record.jobId)
      throw error
    }
    record.child = child
    record.pid = child.pid
    child.once('error', error => {
      void fsp.appendFile(record.paths.log, `\n${String(error)}\n`).catch(() => undefined)
        .then(async () => await finish(record, null))
    })
    child.once('exit', code => { void finish(record, code) })
    child.unref()
    record.timer = setTimeout(() => {
      record.timedOut = true
      if (record.child != null) void records.killGroup(record.pid)
    }, Math.max(0, record.deadlineAt - Date.now()))
    record.timer.unref?.()
    jobs.set(keyOf(record.jobId), record)
    await persist(record)
    log.info('Check job started', { jobId: record.jobId, kind: record.kind, ...(record.app != null ? { app: record.app } : {}) })

    return { jobId: record.jobId, started: true, running: true }
  }

  const recordOf = (
    jobId: string, kind: CheckJobKind, deadlineAt: number, items: number, level?: TestLevel, app?: string,
  ): CheckJobRecord => {
    let settle: (answer: CheckJobAnswer) => void = () => undefined
    const settled = new Promise<CheckJobAnswer>(resolve => { settle = resolve })
    const now = Date.now()

    return {
      jobId, kind, root,
      // Within the bound of what it runs (a process that hangs gives the tree back) and one timer's reach: a later
      // timer would fire at once and kill the job on its start.
      deadlineAt: Math.min(deadlineAt, now + CHECK_JOB_TIMER_MAX, now + (ports.watchdog?.(kind, items) ?? checkJobBoundHelper.boundOf(items))),
      ...(level != null ? { level } : {}),
      ...(app != null ? { app } : {}),
      paths: pathsOf(jobId),
      child: null,
      startedAt: new Date(now).toISOString(),
      timer: null,
      stopped: false,
      timedOut: false,
      finishing: false,
      answer: null,
      settled,
      settle,
      persisting: Promise.resolve(),
    }
  }

  /** The model a job's processes reach: the relay's for a proxied run, the scripted fake's port otherwise. */
  const modelOf = async (jobId: string, ai: TestAiMode | undefined, args: object): Promise<TestModelEndpoint | string> => {
    if (ai !== 'proxied') return { url: `http://127.0.0.1:${plan.test.model}/v1`, key: `scripted-${jobId}` }
    if (!ports.relay.offers(args)) return `a proxied run needs the per-run model relay, and this ${terms.host} has none`

    return await ports.relay.take(jobId, args)
  }

  /**
   * The process environment: the host's allow-listed variables (`childEnvHelper` — no proxy secret, registry password
   * or provider key reaches a target process), the host's own, `extra`, and every test variable replaced by what this
   * level receives.
   */
  const envOf = (
    level: TestLevel | null, values: Partial<Record<TestEnv, string>>, extra: Record<string, string> = {}
  ): Record<string, string> => {
    const env: Record<string, string> = childEnvHelper.compose({ ...ports.childEnv?.(), ...extra })
    for (const entry of TEST_ENV_TABLE) {
      delete env[entry.name]
      const value = values[entry.name]
      if (value != null && level != null && entry.levels.includes(level)) env[entry.name] = value
    }

    return env
  }

  /** The jobs of this tree running in this process, by id. */
  const liveIds = (): Set<string> => new Set([...jobs.values()].filter(job => job.root === root).map(job => job.jobId))

  /**
   * The earlier jobs' folders (logs, reports, artifacts) of a kind's directory, the newest kept and the running ones
   * never touched (D5) — what also bounds the scan for a job a gone process left running.
   */
  const pruneRuns = async (kind: CheckJobKind): Promise<void> => {
    const diagnostics = kind === CheckJobKind.Diagnostics
    await records.prune(p.join(root, diagnostics ? DIAG_JOB_DIR : CHECK_JOB_DIR), ports.keep - 1, {
      exclude: liveIds(),
      idOf: diagnostics
        ? name => DIAG_JOB_FILE_ID.exec(name)?.[1] ?? null
        : name => CHECK_JOB_ID_PATTERN.test(name) ? name : null,
    })
  }

  /**
   * A job a process that is gone started, past its persisted deadline: nothing holds its timer any more, so its
   * processes are killed here and its answer written as timed out. Whether it was.
   */
  const expired = async (jobId: string, state: CheckJobState): Promise<boolean> => {
    if (state.answer != null || !(state.deadlineAt <= Date.now())) return false
    await sweep(jobId)
    const answer: CheckJobAnswer = { jobId, running: false, done: true, timedOut: true }
    await records.write(pathsOf(jobId).state, { ...state, answer })

    return true
  }

  /**
   * The test-level job running in this tree: one in this process's memory, or one a process that is gone started
   * (jobs are detached and outlive it) — an unanswered state file whose marker process is still alive and whose
   * deadline is still ahead (one past it is killed). `null` when the tree is free.
   */
  const runningJob = async (): Promise<string | null> => {
    const own = [...jobs.values()].find(job => job.root === root && job.kind !== CheckJobKind.Diagnostics && job.answer == null)
    if (own != null) return own.jobId
    const entries = await fsp.readdir(p.join(root, CHECK_JOB_DIR)).catch(() => [] as string[])
    for (const jobId of entries.sort()) {
      if (!CHECK_JOB_ID_PATTERN.test(jobId) || jobs.has(keyOf(jobId))) continue
      const state = await readState(jobId)
      if (state == null || state.answer != null || state.kind === CheckJobKind.Diagnostics) continue
      if ((await spawnHelper.findProcesses(`${CHECK_JOB_MARKER}${jobId}`)).length < 1) continue
      if (!await expired(jobId, state)) return jobId
    }

    return null
  }

  const startDiagnostics = async (start: CheckJobStartPlan): Promise<CheckJobAnswer> => {
    const { jobId, request } = start
    const manifest = await fsp.readFile(p.join(root, 'package.json'), 'utf8')
      .then(text => JSON.parse(text) as { scripts?: Record<string, unknown> }).catch(() => null)
    if (typeof manifest?.scripts?.[TARGET_DIAG_SCRIPT_NAME] !== 'string') {
      return refuse(jobId, CheckJobError.Unavailable, `the project has no ${TARGET_DIAG_SCRIPT_NAME} script`)
    }
    if (request != null && !fs.existsSync(p.join(root, request))) {
      return refuse(jobId, CheckJobError.Invalid, `the request file ${request} does not exist`)
    }
    const refused = await ports.integrity('Refused to run diagnostics')
    if (refused != null) return refuse(jobId, CheckJobError.Refused, refused)

    await pruneRuns(CheckJobKind.Diagnostics)
    const record = recordOf(jobId, CheckJobKind.Diagnostics, start.deadlineAt, ports.apps().length)
    await fsp.mkdir(record.paths.dir, { recursive: true })
    await fsp.rm(p.join(root, record.paths.outRef!), { force: true })
    // The marker BEFORE the script name: `bun run` ignores it there, and only what follows `--` reaches the script.
    const argv = [
      'run', `${CHECK_JOB_MARKER}${jobId}`, TARGET_DIAG_SCRIPT_NAME, '--',
      ...(request != null ? ['--request', request] : []), '--out', record.paths.outRef!,
    ]

    return await launch(record, argv, envOf(null, {}))
  }

  const start: CheckJobHelper['start'] = async args => {
    // viable-common's one reading of a start (C3): what every host refuses before it looks at its tree.
    const plan = testCommandHelper.checkStart(args, {
      apps: ports.apps(), idOf: kind => `${kind}-${randomBytes(6).toString('hex')}`,
    })
    if ('error' in plan) return refuse(plan.jobId, plan.error, plan.reason)
    if (plan.kind === CheckJobKind.Diagnostics) return await startDiagnostics(plan)

    const { jobId, scope, files, pattern } = plan
    const level = plan.level!
    const running = await runningJob()
    if (running != null) return refuse(jobId, CheckJobError.Busy, `job ${running} is running in ${terms.place}`)
    const scopeStat = await fsp.stat(p.join(root, scope!)).catch(() => null)
    if (scopeStat == null || !scopeStat.isDirectory()) return refuse(jobId, CheckJobError.Unavailable, `${scope}/ does not exist — no ${level} tests here`)

    let stackEnv: Record<string, string> | undefined
    let stackBackend: Record<string, string> = {}
    let model: TestModelEndpoint | string
    if (plan.stackId != null) {
      const stack = await ports.stacks.envOf(plan.stackId)
      if (typeof stack === 'string') return refuse(jobId, CheckJobError.Unavailable, stack)
      if (plan.ai != null && plan.ai !== stack.ai) {
        return refuse(jobId, CheckJobError.Invalid, `the job asks for a ${plan.ai} model, and stack ${plan.stackId} runs a ${stack.ai} one`)
      }
      if (stack.ai === 'proxied' && level !== TestLevel.E2e) {
        return refuse(jobId, CheckJobError.Invalid, `stack ${plan.stackId} runs a proxied model, which serves the e2e level only, not ${level}`)
      }
      stackEnv = stack.env
      stackBackend = stack.backend ?? {}
      model = { url: stack.env[TestEnv.ModelUrl], key: stack.env[TestEnv.ModelKey] }
    } else {
      model = await modelOf(jobId, plan.ai, args)
    }
    if (typeof model === 'string') return refuse(jobId, CheckJobError.Unavailable, model)
    // From here on the job holds its own relay token (proxied, no stack) until it launches: every way out releases it.
    const relayed = plan.stackId == null && plan.ai === 'proxied'
    let record: CheckJobRecord
    let argv: string[]
    let env: Record<string, string>
    try {
      const refused = await ports.integrity('Refused to run tests')
      if (refused != null) {
        if (relayed) await releaseRelay(jobId)

        return refuse(jobId, CheckJobError.Refused, refused)
      }

      await pruneRuns(plan.kind)
      record = recordOf(jobId, plan.kind, plan.deadlineAt, await checkJobBoundHelper.testsOf(root, scope!, files), level, plan.app)
      await fsp.mkdir(record.paths.artifacts!, { recursive: true })
      // What the stack hands its jobs beyond the contract's table (its sign-in's reset) passes as it is.
      const stackExtra = Object.fromEntries(Object.entries(stackEnv ?? {})
        .filter(([name]) => !TEST_ENV_TABLE.some(entry => entry.name === name)))
      env = envOf(level, {
        [TestEnv.DbSchema]: `test_${level}`,
        ...(ports.identities != null ? { [TestEnv.Identities]: ports.identities } : {}),
        ...stackEnv,
        [TestEnv.ModelUrl]: model.url,
        [TestEnv.ModelKey]: model.key,
        [TestEnv.Artifacts]: record.paths.artifacts!,
        [TestEnv.ChromiumArgs]: ports.chromiumArgs ?? TEST_CHROMIUM_ARGS,
      }, {
        // The tree's own database and broker, explicitly: Bun's `.env` load never overrides a variable already set,
        // and the stack's servers read the same, so a reset or a seed reaches the stack's data — and a job a test
        // enqueues reaches the stack's worker through the stack's own queue store (`stackBackend`, D3).
        ...await ports.jobEnv(level),
        ...stackBackend,
        ...stackExtra,
      })
      // viable-common's one composition (C3): every path `./`-prefixed, the marker before them.
      argv = testCommandHelper.argv({
        junit: record.paths.junitRef!,
        preload: await ports.preload?.({ level, dir: record.paths.dir, ...(stackEnv != null ? { stack: stackEnv } : {}) })
          ?? `${TEST_KIT_PRELOAD}/${level}`,
        pattern,
        ...(TEST_CASE_TIMEOUT_MS[level] != null ? { timeoutMs: TEST_CASE_TIMEOUT_MS[level] } : {}),
        marker: `${CHECK_JOB_MARKER}${jobId}`,
        files,
        scope: scope!,
      })
    } catch (error) {
      if (relayed) await releaseRelay(jobId)
      throw error
    }
    // The token passes to the job: `launch` gives it back if the spawn fails, `finish` when the job ends.
    if (relayed) record.relayed = true

    return await launch(record, argv, env)
  }

  const validRef = (ref: CheckJobRef | undefined): string | null => records.idOf(ref?.jobId, CHECK_JOB_ID_PATTERN)

  const status: CheckJobHelper['status'] = async ref => {
    const jobId = validRef(ref)
    if (jobId == null) return refuse(String(ref?.jobId ?? ''), CheckJobError.Invalid, 'not a job id')
    const record = jobs.get(keyOf(jobId))
    if (record != null) {
      return record.answer ?? { jobId, running: true, logTail: checkReportHelper.tail(await readTail(record.paths.log)) }
    }

    const state = await readState(jobId)
    if (state == null) return refuse(jobId, CheckJobError.Unknown, `no job ${jobId} in ${terms.place}`)
    if (state.answer != null) return state.answer
    if ((await spawnHelper.findProcesses(`${CHECK_JOB_MARKER}${jobId}`)).length > 0) {
      return await expired(jobId, state) ? (await readState(jobId))?.answer ?? { jobId, running: false, done: true } : { jobId, running: true }
    }

    return {
      jobId, running: false, done: true,
      error: `${CheckJobError.Unknown}: job ${jobId} ended while no ${terms.host} watched it — its outcome is unknown`,
    }
  }

  const stop: CheckJobHelper['stop'] = async ref => {
    const jobId = validRef(ref)
    if (jobId == null) return refuse(String(ref?.jobId ?? ''), CheckJobError.Invalid, 'not a job id')
    const record = jobs.get(keyOf(jobId))
    if (record != null) {
      if (record.answer != null) return record.answer
      record.stopped = true
      if (record.child != null) await records.killGroup(record.pid)
      await sweep(jobId)
      const answer = await Promise.race([record.settled, spawnHelper.delay(CHECK_JOB_SETTLE_MS).then(() => null)])

      return answer ?? { jobId, running: false, done: true }
    }

    const state = await readState(jobId)
    const swept = await sweep(jobId)
    if (state == null && swept < 1) return refuse(jobId, CheckJobError.Unknown, `no job ${jobId} in ${terms.place}`)
    if (state?.answer != null) return state.answer
    const answer: CheckJobAnswer = { jobId, running: false, done: true }
    if (state != null) await records.write(pathsOf(jobId).state, { ...state, answer })

    return answer
  }

  return { start, status, stop }
}
