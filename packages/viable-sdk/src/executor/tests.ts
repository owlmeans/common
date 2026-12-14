import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import p from 'node:path'

import {
  CheckJobKind, TARGET_DIAG_SCRIPT_NAME, TEST_AI_MODES, TEST_ENV_TABLE, TestEnv, TestLevel,
  criteriaTagHelper, reportBoundHelper, targetPortsHelper, testCommandHelper,
  type CheckJobAnswer, type CheckJobRef, type CheckJobStartArgs, type TestAiMode,
} from '@owlmeans/viable-common'

import { childEnvHelper } from './child-env.js'
import { makeDetachedRecordUtils } from './detached.js'
import { makeTargetEnvHelper } from './env.js'
import { integrityHelper } from './integrity.js'
import { makeLayoutHelper } from './layout.js'
import { spawnHelper } from './spawn.js'
import {
  CHECK_JOB_DIR, CHECK_JOB_FILES, CHECK_JOB_MARKER, CheckJobError, DIAG_JOB_DIR, TEST_CHROMIUM_ARGS, TEST_KIT_PRELOAD,
} from './tests/consts.js'
import { CHECK_JOB_ID_PATTERN, CHECK_JOB_KINDS, CHECK_JOB_LOG_READ, CHECK_JOB_SETTLE_MS } from './tests/consts.local.js'
import { checkReportHelper } from './tests/report.js'
import type { CheckJobDeps, CheckJobHelper } from './tests/types.js'
import type { CheckJobPaths, CheckJobRecord, CheckJobState } from './tests/types.local.js'
import type { TestModelEndpoint } from './types.js'

/** Every job of every directory, process-wide, by `<root>#<jobId>`: the executor is rebuilt per call. */
const _jobs = new Map<string, CheckJobRecord>()

/**
 * The check jobs of a target on this machine — `bun test` for a level, `bun run viable:diag` for
 * diagnostics — composed here and never read from the target's scripts.
 *
 * A job runs detached in its own process group with its output in a file, so it survives the call that
 * started it and a stop can take everything it started down at once; a deadline timer kills it at
 * `deadlineAt`. Its final answer is written beside its files, so a status read after a restart still
 * has it.
 */
export const makeCheckJobHelper = (dir: string, deps: CheckJobDeps): CheckJobHelper => {
  const root = p.resolve(dir)
  const log = deps.log ?? (() => undefined)
  const records = makeDetachedRecordUtils(log)
  const plan = targetPortsHelper.plan(deps.ports ?? 0)
  const layout = makeLayoutHelper(root)
  const targetEnv = makeTargetEnvHelper(root, { ports: deps.ports })

  const keyOf = (jobId: string): string => `${root}#${jobId}`
  const refuse = (jobId: string, code: CheckJobError, reason: string): CheckJobAnswer =>
    ({ jobId, running: false, error: `${code}: ${reason}` })

  const pathsOf = (jobId: string): CheckJobPaths => {
    if (jobId.startsWith(`${CheckJobKind.Diagnostics}-`)) {
      const dirRef = DIAG_JOB_DIR

      return {
        dir: p.join(root, dirRef),
        log: p.join(root, dirRef, `${jobId}.log`),
        state: p.join(root, dirRef, `${jobId}.job.json`),
        logRef: `${dirRef}/${jobId}.log`,
        outRef: `${dirRef}/${jobId}.json`,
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

  /** The tail of a file, at most `bytes` of it — a runaway log is never read whole. */
  const readTail = async (file: string, bytes = CHECK_JOB_LOG_READ): Promise<string> => {
    const handle = await fsp.open(file, 'r').catch(() => null)
    if (handle == null) return ''
    try {
      const { size } = await handle.stat()
      const length = Math.min(size, bytes)
      const buffer = Buffer.alloc(length)
      await handle.read(buffer, 0, length, size - length)

      return checkReportHelper.tail(buffer.toString('utf8'), bytes)
    } finally {
      await handle.close()
    }
  }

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

  /** Whatever the job's group still holds after its leader ended — a server a test left running. */
  const reapGroup = (pid: number | undefined): void => {
    if (pid == null) return
    try {
      // The group only, never the bare pid: the leader has exited and its pid may already be another's.
      process.kill(-pid, 'SIGKILL')
    } catch {
      // Nothing left in the group.
    }
  }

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

  /** The host's `release` for a relay token this helper asked for; a failure is logged, never thrown. */
  const releaseRelay = async (scope: string): Promise<void> => {
    try {
      await deps.tests?.release?.(scope)
    } catch (error) {
      log(`check job ${scope}: the relay token was not released: ${String(error)}`)
    }
  }

  const finish = async (record: CheckJobRecord, exitCode: number | null): Promise<void> => {
    if (record.finishing) return
    record.finishing = true
    if (record.timer != null) clearTimeout(record.timer)
    reapGroup(record.pid)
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
    log(`check job ${record.jobId} ended (${answer.summary?.status ?? (answer.error != null ? 'failed' : 'done')})`)
    record.settle(answer)
    // The state file holds the final answer from here on; memory keeps only what is running.
    _jobs.delete(keyOf(record.jobId))
  }

  const launch = async (
    record: CheckJobRecord, argv: string[], env: Record<string, string | undefined>
  ): Promise<CheckJobAnswer> => {
    const fd = fs.openSync(record.paths.log, 'a')
    let child
    try {
      // No shell: the arguments are composed here, a `-t` pattern included, and reach bun verbatim.
      child = spawn('bun', argv, { cwd: root, detached: true, stdio: ['ignore', fd, fd], env })
    } finally {
      fs.closeSync(fd)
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
      void spawnHelper.killGroupAndWait(child)
    }, Math.max(0, record.deadlineAt - Date.now()))
    record.timer.unref?.()
    _jobs.set(keyOf(record.jobId), record)
    await persist(record)
    log(`check job ${record.jobId} started: bun ${argv.join(' ')}`)

    return { jobId: record.jobId, started: true, running: true }
  }

  const recordOf = (jobId: string, kind: CheckJobKind, deadlineAt: number, level?: TestLevel, app?: string): CheckJobRecord => {
    let settle: (answer: CheckJobAnswer) => void = () => undefined
    const settled = new Promise<CheckJobAnswer>(resolve => { settle = resolve })

    return {
      jobId, kind, root, deadlineAt,
      ...(level != null ? { level } : {}),
      ...(app != null ? { app } : {}),
      paths: pathsOf(jobId),
      child: null,
      startedAt: new Date().toISOString(),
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

  /** The model a job's processes reach: the stack's, the relay's for a proxied run, the scripted fake's port otherwise. */
  const modelOf = async (jobId: string, ai: TestAiMode | undefined): Promise<TestModelEndpoint | string> => {
    if (ai !== 'proxied') return { url: `http://127.0.0.1:${plan.test.model}/v1`, key: `scripted-${jobId}` }
    if (deps.tests?.relay == null) return 'a proxied run needs the per-run model relay, and this host offers none'

    return await deps.tests.relay(jobId)
  }

  /**
   * The process environment: the host's allow-listed variables (`childEnvHelper` — no proxy secret,
   * registry password or provider key reaches a target process), `extra`, and every test variable
   * replaced by what this level receives.
   */
  const envOf = (
    level: TestLevel, values: Partial<Record<TestEnv, string>>, extra: Record<string, string> = {}
  ): Record<string, string | undefined> => {
    const env: Record<string, string | undefined> = childEnvHelper.compose(extra)
    for (const entry of TEST_ENV_TABLE) {
      delete env[entry.name]
      const value = values[entry.name]
      if (value != null && entry.levels.includes(level)) env[entry.name] = value
    }

    return env
  }

  /**
   * The test-level job running in this directory: one in this process's memory, or one a process that
   * is gone started (jobs are detached and outlive it) — an unanswered state file whose marker process
   * is still alive. `null` when the directory is free.
   */
  const runningJob = async (): Promise<string | null> => {
    const own = [..._jobs.values()].find(job => job.root === root && job.kind !== CheckJobKind.Diagnostics && job.answer == null)
    if (own != null) return own.jobId
    const entries = await fsp.readdir(p.join(root, CHECK_JOB_DIR)).catch(() => [] as string[])
    for (const jobId of entries.sort()) {
      if (!CHECK_JOB_ID_PATTERN.test(jobId) || _jobs.has(keyOf(jobId))) continue
      const state = await readState(jobId)
      if (state == null || state.answer != null || state.kind === CheckJobKind.Diagnostics) continue
      if ((await spawnHelper.findProcesses(`${CHECK_JOB_MARKER}${jobId}`)).length > 0) return jobId
    }

    return null
  }

  const startDiagnostics = async (jobId: string, args: CheckJobStartArgs): Promise<CheckJobAnswer> => {
    const manifest = await fsp.readFile(p.join(root, 'package.json'), 'utf8')
      .then(text => JSON.parse(text) as { scripts?: Record<string, unknown> }).catch(() => null)
    if (typeof manifest?.scripts?.[TARGET_DIAG_SCRIPT_NAME] !== 'string') {
      return refuse(jobId, CheckJobError.Unavailable, `the project has no ${TARGET_DIAG_SCRIPT_NAME} script`)
    }
    let request: string | null = null
    if (args.request != null) {
      request = testCommandHelper.relativeIn(args.request)
      if (request == null) return refuse(jobId, CheckJobError.Invalid, `the request file ${String(args.request)} is outside the project`)
      if (!fs.existsSync(p.join(root, request))) return refuse(jobId, CheckJobError.Invalid, `the request file ${request} does not exist`)
    }
    const refused = await integrityHelper.integrityRefusal(root, 'Refused to run diagnostics')
    if (refused != null) return refuse(jobId, CheckJobError.Refused, refused)

    const record = recordOf(jobId, CheckJobKind.Diagnostics, args.deadlineAt)
    await fsp.mkdir(record.paths.dir, { recursive: true })
    await fsp.rm(p.join(root, record.paths.outRef!), { force: true })
    // The marker BEFORE the script name: `bun run` ignores it there, and only what follows `--` reaches the script.
    const argv = [
      'run', `${CHECK_JOB_MARKER}${jobId}`, TARGET_DIAG_SCRIPT_NAME, '--',
      ...(request != null ? ['--request', request] : []), '--out', record.paths.outRef!,
    ]

    return await launch(record, argv, childEnvHelper.compose())
  }

  const start: CheckJobHelper['start'] = async args => {
    if (args == null || typeof args !== 'object') return refuse('', CheckJobError.Invalid, 'no arguments')
    if (!CHECK_JOB_KINDS.includes(args.kind)) return refuse('', CheckJobError.Invalid, `kind must be one of ${CHECK_JOB_KINDS.join(', ')}, not ${String(args.kind)}`)
    const jobId = `${args.kind}-${randomBytes(6).toString('hex')}`
    if (typeof args.deadlineAt !== 'number' || !Number.isFinite(args.deadlineAt)) {
      return refuse(jobId, CheckJobError.Invalid, 'deadlineAt must be a time in epoch milliseconds')
    }
    if (args.deadlineAt <= Date.now()) return refuse(jobId, CheckJobError.Invalid, 'deadlineAt has already passed')
    if (args.ai != null && !TEST_AI_MODES.includes(args.ai)) {
      return refuse(jobId, CheckJobError.Invalid, `ai must be one of ${TEST_AI_MODES.join(', ')}`)
    }
    if (args.kind === CheckJobKind.Diagnostics) return await startDiagnostics(jobId, args)

    const level = args.kind as string as TestLevel
    // D4: a proxied model is a browser run's alone; unit and integration tests run on the scripted fake.
    if (args.ai === 'proxied' && level !== TestLevel.E2e) {
      return refuse(jobId, CheckJobError.Invalid, `a proxied model serves the e2e level only, not ${level}`)
    }
    if (args.app != null && (typeof args.app !== 'string' || !layout.apps().some(app => app.name === args.app))) {
      return refuse(jobId, CheckJobError.Invalid, `the tree serves no app named ${String(args.app)}`)
    }
    const scope = testCommandHelper.scope(level, args.app ?? undefined)
    const files: string[] = []
    for (const file of args.files ?? []) {
      const normalized = testCommandHelper.relativeIn(file)
      if (normalized == null || !testCommandHelper.inScope(normalized, scope)) {
        return refuse(jobId, CheckJobError.Invalid, `${String(file)} is not inside ${scope}/`)
      }
      files.push(normalized)
    }
    const names = args.names ?? []
    if (!Array.isArray(names) || names.some(name => typeof name !== 'string' || name === '')) {
      return refuse(jobId, CheckJobError.Invalid, 'names must be non-empty test-name patterns')
    }
    const criteria = args.criteria ?? []
    const malformed = Array.isArray(criteria) ? criteria.filter(ref => typeof ref !== 'string' || criteriaTagHelper.parseRef(ref) == null) : ['criteria']
    if (malformed.length > 0) return refuse(jobId, CheckJobError.Invalid, `not <card>/<criterion> refs: ${malformed.map(String).join(', ')}`)
    const pattern = testCommandHelper.namePattern(names, criteria)
    if (pattern != null) {
      try {
        RegExp(pattern)
      } catch (error) {
        return refuse(jobId, CheckJobError.Invalid, `not a test-name pattern: ${String(error)}`)
      }
    }
    if (level === TestLevel.Unit && args.stackId != null) {
      return refuse(jobId, CheckJobError.Invalid, 'a unit job runs without a test stack')
    }
    const running = await runningJob()
    if (running != null) return refuse(jobId, CheckJobError.Busy, `job ${running} is running in this directory`)
    const scopeStat = await fsp.stat(p.join(root, scope)).catch(() => null)
    if (scopeStat == null || !scopeStat.isDirectory()) return refuse(jobId, CheckJobError.Unavailable, `${scope}/ does not exist — no ${level} tests here`)

    let stackEnv: Record<string, string> = {}
    let stackBackend: Record<string, string> = {}
    let model: TestModelEndpoint | string
    if (args.stackId != null) {
      const stack = await deps.stack.envOf(String(args.stackId))
      if (typeof stack === 'string') return refuse(jobId, CheckJobError.Unavailable, stack)
      if (args.ai != null && args.ai !== stack.ai) {
        return refuse(jobId, CheckJobError.Invalid, `the job asks for a ${args.ai} model, and stack ${args.stackId} runs a ${stack.ai} one`)
      }
      if (stack.ai === 'proxied' && level !== TestLevel.E2e) {
        return refuse(jobId, CheckJobError.Invalid, `stack ${args.stackId} runs a proxied model, which serves the e2e level only, not ${level}`)
      }
      stackEnv = stack.env
      stackBackend = stack.backend ?? {}
      model = { url: stack.env[TestEnv.ModelUrl], key: stack.env[TestEnv.ModelKey] }
    } else {
      model = await modelOf(jobId, args.ai)
    }
    if (typeof model === 'string') return refuse(jobId, CheckJobError.Unavailable, model)
    const relayed = args.stackId == null && args.ai === 'proxied'
    const refused = await integrityHelper.integrityRefusal(root, 'Refused to run tests')
    if (refused != null) {
      if (relayed) await releaseRelay(jobId)

      return refuse(jobId, CheckJobError.Refused, refused)
    }

    const record = recordOf(jobId, args.kind, args.deadlineAt, level, args.app)
    if (relayed) record.relayed = true
    await fsp.mkdir(record.paths.artifacts!, { recursive: true })
    // The tree's own database and broker, explicitly: Bun's `.env` load never overrides a variable already set, and
    // the stack's servers read these (`backendEnv`), so a reset or a seed reaches the stack's data and a job a test
    // enqueues reaches its worker — under the stack's own key prefix (`stackBackend`).
    const backend = level === TestLevel.Unit ? {} : await targetEnv.backendEnv()
    const database = backend.DATABASE_URL
    const broker = backend.VALKEY_URL
    const env = envOf(level, {
      [TestEnv.DbSchema]: `test_${level}`,
      ...stackEnv,
      [TestEnv.ModelUrl]: model.url,
      [TestEnv.ModelKey]: model.key,
      [TestEnv.Artifacts]: record.paths.artifacts!,
      ...(deps.tests?.identities != null ? { [TestEnv.Identities]: deps.tests.identities } : {}),
      [TestEnv.ChromiumArgs]: deps.tests?.chromiumArgs ?? TEST_CHROMIUM_ARGS,
    }, {
      ...(database != null && database !== '' ? { DATABASE_URL: database } : {}),
      ...(broker != null && broker !== '' ? { VALKEY_URL: broker } : {}),
      ...stackBackend,
    })
    // viable-common's one composition (C3): every path `./`-prefixed, the marker before them.
    const argv = testCommandHelper.argv({
      junit: record.paths.junitRef!,
      preload: deps.tests?.preload?.(level) ?? `${TEST_KIT_PRELOAD}/${level}`,
      pattern,
      marker: `${CHECK_JOB_MARKER}${jobId}`,
      files,
      scope,
    })

    return await launch(record, argv, env)
  }

  const validRef = (ref: CheckJobRef | undefined): string | null => records.idOf(ref?.jobId, CHECK_JOB_ID_PATTERN)

  const status: CheckJobHelper['status'] = async ref => {
    const jobId = validRef(ref)
    if (jobId == null) return refuse(String(ref?.jobId ?? ''), CheckJobError.Invalid, 'not a job id')
    const record = _jobs.get(keyOf(jobId))
    if (record != null) {
      return record.answer ?? { jobId, running: true, logTail: checkReportHelper.tail(await readTail(record.paths.log)) }
    }

    const state = await readState(jobId)
    if (state == null) return refuse(jobId, CheckJobError.Unknown, `no job ${jobId} in this directory`)
    if (state.answer != null) return state.answer
    if ((await spawnHelper.findProcesses(`${CHECK_JOB_MARKER}${jobId}`)).length > 0) return { jobId, running: true }

    return {
      jobId, running: false, done: true,
      error: `${CheckJobError.Unknown}: job ${jobId} ended while no executor watched it — its outcome is unknown`,
    }
  }

  const stop: CheckJobHelper['stop'] = async ref => {
    const jobId = validRef(ref)
    if (jobId == null) return refuse(String(ref?.jobId ?? ''), CheckJobError.Invalid, 'not a job id')
    const record = _jobs.get(keyOf(jobId))
    if (record != null) {
      if (record.answer != null) return record.answer
      record.stopped = true
      if (record.child != null) await spawnHelper.killGroupAndWait(record.child)
      await sweep(jobId)
      const answer = await Promise.race([record.settled, spawnHelper.delay(CHECK_JOB_SETTLE_MS).then(() => null)])

      return answer ?? { jobId, running: false, done: true }
    }

    const state = await readState(jobId)
    const swept = await sweep(jobId)
    if (state == null && swept < 1) return refuse(jobId, CheckJobError.Unknown, `no job ${jobId} in this directory`)
    if (state?.answer != null) return state.answer
    const answer: CheckJobAnswer = { jobId, running: false, done: true }
    if (state != null) await records.write(pathsOf(jobId).state, { ...state, answer })

    return answer
  }

  return { start, status, stop }
}
