import { textUtils } from '../utils/text.js'
import { TEST_ARTIFACT_KINDS, TEST_LOG_TAIL_BYTES, TEST_REPORT_CASE_NAMES } from './consts.js'
import { reportBoundHelper } from './bound.js'
import { junitHelper } from './junit.js'
import { LOG_FILE_HEADER, LOG_RULE, LOG_UNHANDLED_HEADING } from './report/consts.local.js'
import type { TestLogError, TestReportHelper, TestReportOptions, TestReportRelativePath } from './report/types.js'
import type { TestArtifact, TestArtifactKind, TestCaseResult, TestRunStatus } from './types.js'

export const createTestReportHelper = (options: TestReportOptions = {}): TestReportHelper => {
  /** `/`-separated, `.` and `..` resolved, absolute. */
  const absolute = (path: string): string => {
    const parts: string[] = []
    for (const part of path.split('/')) {
      if (part === '' || part === '.') continue
      if (part === '..') parts.pop()
      else parts.push(part)
    }

    return `/${parts.join('/')}`
  }

  const posixRelative: TestReportRelativePath = (root, file) => {
    const base = absolute(root)
    const resolved = absolute(file.startsWith('/') ? file : `${base}/${file}`)
    const prefix = base === '/' ? '/' : `${base}/`

    return resolved.startsWith(prefix) && resolved !== base ? resolved.slice(prefix.length) : null
  }

  const relativeTo = options.relativeTo ?? posixRelative

  const logErrors: TestReportHelper['logErrors'] = log => {
    const lines = textUtils.stripAnsi(log).split(/\r?\n/)
    const found: TestLogError[] = []
    let file = ''
    for (let at = 0; at < lines.length; at++) {
      const header = LOG_FILE_HEADER.exec(lines[at])
      if (header != null) {
        file = header[1]
        continue
      }
      if (lines[at].trim() !== LOG_UNHANDLED_HEADING) continue

      // The block is fenced by two rules: the first right under the heading, the second after the error.
      let cursor = at + 1
      while (cursor < lines.length && !LOG_RULE.test(lines[cursor].trim())) cursor++
      const body: string[] = []
      for (cursor++; cursor < lines.length && !LOG_RULE.test(lines[cursor].trim()); cursor++) body.push(lines[cursor])
      found.push({ file, message: body.join('\n').trim() })
      at = cursor
    }

    return found
  }

  const tail: TestReportHelper['tail'] = (text, bytes = TEST_LOG_TAIL_BYTES) => {
    let size = 0
    let start = text.length
    while (start > 0) {
      let at = start - 1
      const code = text.charCodeAt(at)
      // A low surrogate after its high one: the two are one four-byte character.
      if (code >= 0xdc00 && code <= 0xdfff && at > 0) {
        const high = text.charCodeAt(at - 1)
        if (high >= 0xd800 && high <= 0xdbff) at--
      }
      // A pair reads as its code point (4 bytes); anything else as its own unit (a lone surrogate counts 3).
      const width = textUtils.utf8Width(start - at === 2 ? text.codePointAt(at) ?? code : code)
      if (size + width > bytes) break
      size += width
      start = at
    }

    return start === 0 ? text : text.slice(start)
  }

  const isKind = (value: unknown): value is TestArtifactKind =>
    typeof value === 'string' && TEST_ARTIFACT_KINDS.includes(value as TestArtifactKind)

  const attachArtifacts: TestReportHelper['attachArtifacts'] = (cases, sidecar, root) => {
    const entries: unknown[] = Array.isArray(sidecar)
      ? sidecar
      : Array.isArray((sidecar as { artifacts?: unknown } | null)?.artifacts)
        ? (sidecar as { artifacts: unknown[] }).artifacts
        : []
    if (entries.length < 1) return cases

    return cases.map(item => {
      const own: TestArtifact[] = []
      for (const entry of entries) {
        const record = entry as Record<string, unknown> | null
        if (record == null || typeof record !== 'object' || !isKind(record.kind) || typeof record.path !== 'string') continue
        const name = typeof record.test === 'string' ? record.test : typeof record.name === 'string' ? record.name : null
        const matches = record.id === item.id
          || (name === item.name && (typeof record.file !== 'string' || record.file === item.file))
        if (!matches) continue
        const path = relativeTo(root, record.path)
        if (path != null) own.push({ kind: record.kind, path })
      }

      return own.length > 0 ? { ...item, artifacts: [...item.artifacts, ...own] } : item
    })
  }

  const synthetic = (file: string, name: string, message: string): TestCaseResult => ({
    id: file === '' ? name : `${file} > ${name}`,
    file,
    suite: [],
    name,
    criteria: [],
    status: 'error',
    message: reportBoundHelper.message(message),
    durationMs: 0,
    artifacts: [],
  })

  const isFailing = reportBoundHelper.isFailing

  /**
   * The file an error block belongs to: its own header's when that file reported cases; else the reported file its
   * stack names (the header lost past the log's tail, or a console line read as one), the longest name first;
   * else its header's as read (`''` when none was).
   */
  const placeOf = (error: TestLogError, reported: ReadonlySet<string>): string => {
    if (reported.has(error.file)) return error.file
    const named = [...reported].filter(file => file !== '' && error.message.includes(file))
      .sort((left, right) => right.length - left.length)[0]

    return named ?? error.file
  }

  const compose: TestReportHelper['compose'] = input => {
    const parsed = input.junit != null ? junitHelper.parse(input.junit) : null
    const real = parsed?.cases ?? []
    const reported = new Set(real.map(item => item.file))
    const errors = logErrors(input.log).map(error => ({ ...error, file: placeOf(error, reported) }))

    // A file that never reached the JUnit file failed to load; an error under a file that did is one
    // thrown between its tests. Both fail the run, and both are cases so a summary names them. An error
    // whose file is unknown (no header left in the log) is a load error only when no file reported a case:
    // with cases reported, the files loaded, and it is one thrown between tests of an unknown file.
    const loadErrors = errors.filter(error => !reported.has(error.file) && (error.file !== '' || real.length < 1))
    const isLoad = (error: TestLogError): boolean => loadErrors.includes(error)
    const extra = errors.map(error => synthetic(
      error.file, isLoad(error) ? TEST_REPORT_CASE_NAMES.load : TEST_REPORT_CASE_NAMES.unhandled, error.message
    ))

    const setup: string[] = loadErrors.map(error => error.file === '' ? error.message : `${error.file}: ${error.message}`)
    if (parsed?.malformed != null && real.length < 1) setup.push(`The JUnit report is unreadable: ${parsed.malformed}`)
    if (input.timedOut) setup.push('The job passed its deadline and was killed.')
    const unexplained = !input.stopped && !input.timedOut && input.exitCode !== 0
      && [...real, ...extra].every(item => !isFailing(item))
    if (unexplained) {
      const why = `bun test exited ${input.exitCode ?? 'by a signal'} with no failing case:\n${tail(textUtils.stripAnsi(input.log), 2048).trim()}`
      setup.push(why)
      extra.push(synthetic('', TEST_REPORT_CASE_NAMES.run, why))
    }

    const cases = attachArtifacts([...real, ...extra], input.sidecar, input.root)
    // A failing exit with every case passed is the run's setup or environment (a preload, a hook outside every
    // test, a taken port): `error`, so no repair of the app starts for it — its synthetic case only names it.
    const status: TestRunStatus = input.stopped
      ? 'stopped'
      : input.timedOut || loadErrors.length > 0 || unexplained || (real.length < 1 && input.exitCode !== 0)
        ? 'error'
        : cases.some(isFailing)
          ? 'failed'
          : input.exitCode !== 0 ? 'error' : 'passed'

    const setupError = setup.length > 0 ? setup.join('\n\n') : undefined

    return {
      runId: input.runId,
      level: input.level,
      status,
      cases,
      ...(setupError != null ? { setupError } : {}),
      logPath: input.logPath,
      ...(input.app != null ? { app: input.app } : {}),
    }
  }

  return { logErrors, tail, attachArtifacts, compose }
}

export const testReportHelper = createTestReportHelper()
