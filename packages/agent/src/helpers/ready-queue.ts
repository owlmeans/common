import { ReadyQueueError } from '../errors.js'
import { deadlineHelper } from './deadline.js'
import { DEFAULT_READY_CONCURRENCY, READY_WRITES_ALL } from './ready-queue/consts.js'
import type { ReadyRecord } from './ready-queue/types.local.js'
import type {
  ReadyItem, ReadyOutcome, ReadyQueueHelper, ReadyQueueOptions, ReadyQueueResult, ReadyWork, ReadyWorkContext,
} from './ready-queue/types.js'

export const createReadyQueueHelper = (): ReadyQueueHelper => {
  /** `./a/b/` and `a/b` are one path; `.` is the root. */
  const normalize = (path: string): string => {
    const trimmed = path.trim().replace(/^(\.\/)+/, '').replace(/\/+$/, '')

    return trimmed === '.' ? '' : trimmed
  }

  const overlaps: ReadyQueueHelper['overlaps'] = (a, b) => {
    const left = normalize(a)
    const right = normalize(b)
    if (left === READY_WRITES_ALL || right === READY_WRITES_ALL || left === '' || right === '') {
      return true
    }

    return left === right || left.startsWith(`${right}/`) || right.startsWith(`${left}/`)
  }

  const validate: ReadyQueueHelper['validate'] = items => {
    const faults: string[] = []
    const keys = new Set<string>()
    for (const item of items) {
      if (keys.has(item.key)) {
        faults.push(`duplicate key "${item.key}"`)
      }
      keys.add(item.key)
    }
    for (const item of items) {
      for (const before of item.after ?? []) {
        if (!keys.has(before)) {
          faults.push(`"${item.key}" waits on unknown "${before}"`)
        }
      }
    }

    // Kahn's walk over the known edges: whatever it cannot reach sits on a cycle, or waits on one.
    const waiting = new Map(items.map(item => [item.key, new Set((item.after ?? []).filter(before => keys.has(before)))]))
    const free = [...waiting.entries()].filter(([, before]) => before.size === 0).map(([key]) => key)
    while (free.length > 0) {
      const done = free.shift()!
      waiting.delete(done)
      for (const [key, before] of waiting) {
        if (before.delete(done) && before.size === 0) {
          free.push(key)
        }
      }
    }
    if (waiting.size > 0) {
      faults.push(`a cycle through ${[...waiting.keys()].map(key => `"${key}"`).join(', ')}`)
    }

    if (faults.length > 0) {
      throw new ReadyQueueError(faults.join('; '))
    }
  }

  const run = async <T, R>(
    items: readonly ReadyItem<T>[], work: ReadyWork<T, R>, options: ReadyQueueOptions = {},
  ): Promise<ReadyQueueResult<R>> => {
    validate(items)

    const cap = capOf(options.concurrency)
    const conflicts = options.conflicts ?? overlaps
    const records: ReadyRecord<T, R>[] = items.map(item => ({ item, status: 'pending' }))
    const byKey = new Map(records.map(record => [record.item.key, record]))
    const running = new Set<ReadyRecord<T, R>>()
    const started: string[] = []
    const context: ReadyWorkContext = {
      ...(options.deadlineAt != null ? { deadlineAt: options.deadlineAt } : {}),
      ...(options.stop != null ? { stop: options.stop } : {}),
    }
    let stopped: 'deadline' | 'stop' | undefined
    let wake: () => void = () => undefined

    const wholeTree = (record: ReadyRecord<T, R>): boolean =>
      (record.item.writes ?? []).some(entry => normalize(entry) === READY_WRITES_ALL)

    /** An item holding `*` runs alone — beside nothing, items without writes included; else write sets decide. */
    const clashes = (record: ReadyRecord<T, R>): boolean => {
      if (running.size === 0) return false
      if (wholeTree(record) || [...running].some(wholeTree)) return true
      const writes = record.item.writes ?? []

      return writes.length > 0 && [...running].some(other =>
        (other.item.writes ?? []).some(theirs => writes.some(mine => conflicts(mine, theirs))))
    }

    const start = (record: ReadyRecord<T, R>): void => {
      record.status = 'running'
      record.startedAt = Date.now()
      running.add(record)
      started.push(record.item.key)
      // Through a microtask, so a work that throws synchronously is an outcome like any other.
      void Promise.resolve()
        .then(async () => await work(record.item, context))
        .then(
          result => {
            record.status = 'done'
            record.result = result
          },
          (error: unknown) => {
            record.status = 'failed'
            record.error = error instanceof Error ? error : new Error(String(error))
          },
        )
        .finally(() => {
          record.endedAt = Date.now()
          running.delete(record)
          wake()
        })
    }

    const schedule = (): void => {
      // A failed or skipped dependency skips its dependents, and theirs in turn — to a fixed point,
      // because the given order need not be a topological one.
      let changed = true
      while (changed) {
        changed = false
        for (const record of records) {
          if (record.status !== 'pending') continue
          const blockedBy = (record.item.after ?? []).filter(before => {
            const status = byKey.get(before)!.status
            return status === 'failed' || status === 'skipped'
          })
          if (blockedBy.length > 0) {
            record.status = 'skipped'
            record.reason = 'dependency'
            record.blockedBy = blockedBy
            changed = true
          }
        }
      }

      const halt = options.stop?.aborted === true ? 'stop' : deadlineHelper.passed(options.deadlineAt) ? 'deadline' : null
      if (halt != null) {
        for (const record of records) {
          if (record.status !== 'pending') continue
          record.status = 'skipped'
          record.reason = halt
          stopped ??= halt
        }

        return
      }

      const now = Date.now()
      const ready = records.filter(record => record.status === 'pending'
        && (record.item.after ?? []).every(before => byKey.get(before)!.status === 'done'))
      for (const record of ready) {
        record.readyAt ??= now
      }
      for (const record of ready) {
        if (running.size >= cap) break
        if (!clashes(record)) {
          start(record)
        }
      }
    }

    for (;;) {
      schedule()
      if (running.size === 0) break
      await new Promise<void>(resolve => { wake = resolve })
    }

    const outcomeOf = (record: ReadyRecord<T, R>): ReadyOutcome<R> => ({
      key: record.item.key,
      // Every record has settled once nothing runs: a pending one with no running item would be on a
      // cycle, which `validate` refused.
      status: record.status as ReadyOutcome<R>['status'],
      ...(record.status === 'done' ? { result: record.result as R } : {}),
      ...(record.error != null ? { error: record.error } : {}),
      ...(record.reason != null ? { reason: record.reason } : {}),
      ...(record.blockedBy != null ? { blockedBy: record.blockedBy } : {}),
      ...(record.readyAt != null ? { readyAt: record.readyAt } : {}),
      ...(record.startedAt != null ? { startedAt: record.startedAt } : {}),
      ...(record.endedAt != null ? { endedAt: record.endedAt } : {}),
    })

    return { outcomes: records.map(outcomeOf), started, ...(stopped != null ? { stopped } : {}) }
  }

  /** A cap of at least one; `Infinity` is no cap; anything unreadable is the default. */
  const capOf = (concurrency?: number): number => {
    if (concurrency === Infinity) return Infinity
    if (concurrency == null || !Number.isFinite(concurrency)) return DEFAULT_READY_CONCURRENCY

    return Math.max(1, Math.floor(concurrency))
  }

  return { run, validate, overlaps }
}

export const readyQueueHelper = createReadyQueueHelper()
