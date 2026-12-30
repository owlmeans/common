import type { TestStackTrouble } from '@owlmeans/viable-common'
import { stackSecretUtils } from './secrets.js'
import {
  STACK_LOG_AROUND, STACK_LOG_CAUSE, STACK_LOG_EVENT, STACK_LOG_FOREIGN, STACK_LOG_FRAME, STACK_LOG_HEAD, STACK_LOG_JOB,
  STACK_LOG_JSON, STACK_LOG_MODEL, STACK_LOG_NOISE, STACK_LOG_REASON, STACK_LOG_THROWN, STACK_LOG_VARIES,
  STACK_MODEL_KEY_CHARS, STACK_MODEL_REFUSED, STACK_MODEL_SILENT, STACK_MODEL_SILENT_SAID, STACK_TROUBLE_CHARS,
  STACK_TROUBLE_CUT, STACK_TROUBLE_ENTRIES, STACK_TROUBLE_FRAMES, STACK_TROUBLE_LOG_BYTES, STACK_TROUBLE_MODEL,
} from './trouble/consts.js'
import type { StackLog, StackLogError, StackLogRecord, StackTroubleDeps, StackTroubleEntry, StackTroubleUtils } from './trouble/types.js'

/** See {@link StackTroubleUtils}. */
export const makeStackTroubleUtils = ({ root, readTail, log }: StackTroubleDeps): StackTroubleUtils => {
  const flat = (text: string): string => text.replace(/\s+/g, ' ').trim()

  const parsed = (text: string): unknown => {
    try {
      return JSON.parse(text)
    } catch {
      return null
    }
  }

  const errorOf = (value: unknown): StackLogError | null => value != null && typeof value === 'object' ? value : null

  const saidBy = ({ name, message }: StackLogError): string => [name, message].filter(part => typeof part === 'string' && part !== '').join(': ')

  const causesOf = (value: unknown): string[] => {
    const cause = errorOf(value)

    return cause == null ? [] : [saidBy(cause), ...causesOf(cause.cause)]
  }

  /** A record of the logger's text format; `null` for a line that opens none. */
  const textRecord = (line: string): StackLogRecord | null => {
    const match = STACK_LOG_HEAD.exec(line)
    if (match == null) return null
    const [, at, level, scope, rest] = match
    const cause = STACK_LOG_CAUSE.exec(rest)
    const written = cause != null ? parsed(cause[1]) : null

    return {
      at, order: at, level, scope,
      head: (cause != null ? rest.slice(0, cause.index) : rest).replace(STACK_LOG_NOISE, ''),
      under: [], traced: false, thrown: false,
      causes: typeof written === 'string' ? causesOf(parsed(written)) : [],
      job: rest.includes(` event=${STACK_LOG_JOB}`),
    }
  }

  /** A record of the logger's JSON format; `null` for a line that is none. */
  const jsonRecord = (line: string): StackLogRecord | null => {
    if (!line.startsWith(STACK_LOG_JSON)) return null
    const record = parsed(line) as { time?: unknown, level?: unknown, scope?: unknown, msg?: unknown, event?: unknown, data?: unknown, err?: unknown } | null
    if (record == null || typeof record.time !== 'string' || typeof record.level !== 'string') return null
    const error = errorOf(record.err)
    const data = record.data != null && typeof record.data === 'object' && !Array.isArray(record.data)
      ? Object.entries(record.data).filter(([key]) => key !== 'incidentId').map(([key, value]) => ` ${key}=${JSON.stringify(value)}`).join('')
      : record.data != null ? ` ${JSON.stringify(record.data)}` : ''
    const under = error == null ? [] : typeof error.stack === 'string' ? error.stack.split('\n') : [saidBy(error)]

    return {
      at: record.time, order: record.time, level: record.level.toUpperCase(), scope: String(record.scope ?? ''),
      head: `${String(record.msg ?? '')}${data}`, under, traced: under.some(each => STACK_LOG_FRAME.test(each)), thrown: false,
      causes: causesOf(error?.cause), job: record.event === STACK_LOG_JOB,
    }
  }

  /** Whether an error line starts an error of its own, rather than saying what the record above it failed of. */
  const isThrown = (line: string, above: StackLogRecord | null): boolean => {
    if (!STACK_LOG_THROWN.test(line)) return false
    if (above == null || above.traced || above.level === 'INFO' || above.level === 'DEBUG') return true

    // The logger names an error by its class; only the runtime calls it `error`.
    return above.under.length < 1 && line.startsWith('error: ')
  }

  const recordsOf = (text: string): StackLogRecord[] => {
    const records: StackLogRecord[] = []
    let open: StackLogRecord | null = null
    let order = ''
    for (const line of text.split('\n')) {
      if (line.startsWith(STACK_LOG_EVENT) || STACK_LOG_AROUND.test(line)) {
        open = null
        continue
      }
      const whole = jsonRecord(line)
      const next: StackLogRecord | null = whole ?? textRecord(line) ?? (isThrown(line, open)
        ? { order, level: 'ERROR', scope: '', head: line, under: [], causes: [], traced: false, job: false, thrown: true }
        : null)
      if (next != null) {
        records.push(next)
        // A JSON record is one line: nothing under it is its own.
        open = whole == null ? next : null
        order = next.order
        continue
      }
      if (open == null || line.trim() === '') continue
      open.under.push(line)
      if (STACK_LOG_FRAME.test(line)) open.traced = true
    }

    return records
  }

  /** The first calls of a trace, the application's own where it has any, their files named from the tree. */
  const framesOf = (under: readonly string[]): string[] => {
    const frames = under.filter(line => STACK_LOG_FRAME.test(line))
    const own = frames.filter(line => !STACK_LOG_FOREIGN.test(line))

    return (own.length > 0 ? own : frames).slice(0, STACK_TROUBLE_FRAMES).map(line => line.replaceAll(`${root}/`, ''))
  }

  const textOf = ({ head, under, causes, thrown }: StackLogRecord): string => {
    const first = under.findIndex(line => STACK_LOG_FRAME.test(line))
    // Under an uncaught error the runtime prints the error's fields: they repeat it.
    const said = thrown ? '' : flat((first < 0 ? under : under.slice(0, first)).join(' '))

    return flat([head, ...(said !== '' ? [`: ${said}`] : []), ...causes.map(cause => `; caused by ${cause}`), ...framesOf(under)].join(''))
  }

  /** The model call a record tells of that nobody answered; `null` when it tells of none. */
  const modelOf = ({ scope, head, under, causes }: StackLogRecord): string | null => {
    const written = STACK_LOG_REASON.exec(head)
    const reason = written != null ? String(parsed(written[1]) ?? '') : ''
    const refused = STACK_MODEL_REFUSED.exec([reason, ...causes, ...under, head].join('\n'))
    if (refused != null) return refused[0]
    const failed = scope === STACK_LOG_MODEL ? reason : ''

    return STACK_MODEL_SILENT.test(failed) ? `${STACK_MODEL_SILENT_SAID}${failed.replace(/^Error: /, '')}` : null
  }

  const read: StackTroubleUtils['read'] = async (logs, secrets) => {
    const scrub = stackSecretUtils.scrubOf(secrets)
    const told = new Map<string, StackTroubleEntry>()

    const tell = (part: string, record: StackLogRecord, text: string): void => {
      const said = scrub(text)
      const model = part === STACK_TROUBLE_MODEL
      const key = `${part} ${model ? said.slice(0, STACK_MODEL_KEY_CHARS) : said.replace(STACK_LOG_VARIES, '')}`
      const before = told.get(key)
      // The application's own error over a call the model's client already told of is no second call.
      if (model && before != null && record.scope !== STACK_LOG_MODEL) return
      told.delete(key)
      told.set(key, {
        part, text: said, order: record.order, times: (before?.times ?? 0) + 1, ...(record.at != null ? { at: record.at } : {}),
      })
    }

    const entryOf = ({ part, text, at, times }: StackTroubleEntry): TestStackTrouble => {
      const count = times > 1 ? ` (${times} times)` : ''
      const room = STACK_TROUBLE_CHARS - count.length

      return {
        part, text: `${text.length > room ? `${text.slice(0, room - STACK_TROUBLE_CUT.length)}${STACK_TROUBLE_CUT}` : text}${count}`,
        ...(at != null ? { at } : {}),
      }
    }

    const linesOf = async ({ file }: StackLog): Promise<string> => {
      const tail = await readTail(file, STACK_TROUBLE_LOG_BYTES)
      // A longer log is read from the middle of a line (its first character may be cut too): what that line began with is
      // unknown, a value of the environment included, so it goes.
      const cut = Buffer.byteLength(tail) >= STACK_TROUBLE_LOG_BYTES - 4
      const end = tail.indexOf('\n')

      return !cut ? tail : end < 0 ? '' : tail.slice(end + 1)
    }

    /**
     * A record without the secrets. Never the log before it is read into records: an owner's value may be a word the log
     * is written with (a year, a level), and without it no line would be known for what it is.
     */
    const cleaned = (record: StackLogRecord): StackLogRecord =>
      ({ ...record, head: scrub(record.head), under: record.under.map(scrub), causes: record.causes.map(scrub) })

    try {
      for (const each of logs) {
        for (const record of recordsOf(await linesOf(each))) {
          const model = modelOf(record)
          if (model != null) tell(STACK_TROUBLE_MODEL, record, model)
          if (record.level === 'ERROR' || record.job) tell(each.part, record, textOf(cleaned(record)))
        }
      }
    } catch (error) {
      log.warn('What a test stack reported was not read', { error })

      return []
    }

    return [...told.values()].sort((left, right) => left.order < right.order ? -1 : left.order > right.order ? 1 : 0)
      .slice(-STACK_TROUBLE_ENTRIES).map(entryOf)
  }

  return { read }
}
