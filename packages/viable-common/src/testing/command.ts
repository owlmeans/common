import { TARGET_TEST_DIR } from '../integrity/consts.js'
import { CheckJobError, CheckJobKind, TEST_AI_MODES, TestLevel } from './consts.js'
import { criteriaTagHelper } from './tags.js'
import type { CheckJobStartArgs } from './types.js'
import type { CheckJobStartPlan, CheckJobStartRefusal, TestCommandHelper } from './command/types.js'
import { CHECK_JOB_KINDS } from './command/consts.local.js'

export const createTestCommandHelper = (): TestCommandHelper => {
  const scope: TestCommandHelper['scope'] = (level, app) => [TARGET_TEST_DIR, level, ...(app != null ? [app] : [])].join('/')

  const relativeIn: TestCommandHelper['relativeIn'] = file => {
    if (typeof file !== 'string' || file.trim() === '') return null
    const slashed = file.replace(/\\/g, '/')
    if (slashed.startsWith('/')) return null
    const parts: string[] = []
    for (const part of slashed.split('/')) {
      if (part === '' || part === '.') continue
      if (part !== '..') parts.push(part)
      else if (parts.length === 0 || parts[parts.length - 1] === '..') parts.push(part)
      else parts.pop()
    }
    const normalized = parts.join('/')

    return normalized === '..' || normalized.startsWith('../') ? null : normalized
  }

  const inScope: TestCommandHelper['inScope'] = (file, folder) => file === folder || file.startsWith(`${folder}/`)

  const namePattern: TestCommandHelper['namePattern'] = (names, criteria) => {
    const parts = [...names, ...(criteria.length > 0 ? [criteriaTagHelper.namePattern([...criteria])] : [])]

    return parts.length > 0 ? parts.map(part => `(?:${part})`).join('|') : null
  }

  const argv: TestCommandHelper['argv'] = input => [
    'test', '--reporter=junit', '--reporter-outfile', input.junit,
    '--preload', input.preload,
    ...(input.timeoutMs != null ? ['--timeout', String(input.timeoutMs)] : []),
    ...(input.pattern != null ? ['-t', input.pattern] : []),
    ...(input.marker != null ? [input.marker] : []),
    ...(input.files.length > 0 ? input.files : [input.scope]).map(file => `./${file}`),
  ]

  const checkStart: TestCommandHelper['checkStart'] = (input, context) => {
    const refuse = (jobId: string, reason: string): CheckJobStartRefusal => ({ jobId, error: CheckJobError.Invalid, reason })
    if (input == null || typeof input !== 'object') return refuse('', 'no arguments')
    const args = input as Partial<CheckJobStartArgs>
    const kind = args.kind as CheckJobKind
    if (!CHECK_JOB_KINDS.includes(kind)) return refuse('', `kind must be one of ${CHECK_JOB_KINDS.join(', ')}, not ${String(args.kind)}`)
    const jobId = context.idOf(kind)
    const deadlineAt = args.deadlineAt
    if (typeof deadlineAt !== 'number' || !Number.isFinite(deadlineAt)) {
      return refuse(jobId, 'deadlineAt must be a time in epoch milliseconds')
    }
    if (deadlineAt <= (context.now ?? Date.now())) return refuse(jobId, 'deadlineAt has already passed')
    const ai = args.ai
    if (ai != null && !TEST_AI_MODES.includes(ai)) return refuse(jobId, `ai must be one of ${TEST_AI_MODES.join(', ')}`)
    const common = { jobId, kind, deadlineAt, ...(ai != null ? { ai } : {}) }
    if (kind === CheckJobKind.Diagnostics) {
      if (args.request == null) return { ...common, files: [], pattern: null }
      const request = relativeIn(args.request)
      if (request == null) return refuse(jobId, `the request file ${String(args.request)} is outside the project`)

      return { ...common, request, files: [], pattern: null }
    }

    const level = kind as string as TestLevel
    // D4: a proxied model is a browser run's alone; unit and integration tests run on the scripted fake.
    if (ai === 'proxied' && level !== TestLevel.E2e) return refuse(jobId, `a proxied model serves the e2e level only, not ${level}`)
    const app = args.app
    if (app != null && (typeof app !== 'string' || !context.apps.includes(app))) {
      return refuse(jobId, `the tree serves no app named ${String(app)}`)
    }
    const folder = scope(level, app ?? undefined)
    const listed: unknown = args.files ?? []
    if (!Array.isArray(listed)) return refuse(jobId, 'files must be a list of project-relative paths')
    const files: string[] = []
    for (const file of listed) {
      const normalized = relativeIn(file)
      if (normalized == null || !inScope(normalized, folder)) return refuse(jobId, `${String(file)} is not inside ${folder}/`)
      files.push(normalized)
    }
    const names: unknown = args.names ?? []
    if (!Array.isArray(names) || names.some(name => typeof name !== 'string' || name === '')) {
      return refuse(jobId, 'names must be non-empty test-name patterns')
    }
    const criteria: unknown = args.criteria ?? []
    const malformed = Array.isArray(criteria)
      ? criteria.filter(ref => typeof ref !== 'string' || criteriaTagHelper.parseRef(ref) == null)
      : ['criteria']
    if (malformed.length > 0) return refuse(jobId, `not <card>/<criterion> refs: ${malformed.map(String).join(', ')}`)
    const pattern = namePattern(names as string[], criteria as string[])
    if (pattern != null) {
      try {
        RegExp(pattern)
      } catch (error) {
        return refuse(jobId, `not a test-name pattern: ${String(error)}`)
      }
    }
    if (level === TestLevel.Unit && args.stackId != null) return refuse(jobId, 'a unit job runs without a test stack')

    const plan: CheckJobStartPlan = {
      ...common, level, scope: folder, files, pattern,
      ...(app != null ? { app } : {}),
      ...(args.stackId != null ? { stackId: String(args.stackId) } : {}),
    }

    return plan
  }

  return { scope, relativeIn, inScope, namePattern, argv, checkStart }
}

export const testCommandHelper = createTestCommandHelper()
