import { describe, expect, test } from 'bun:test'
import { DEFAULT_READY_CONCURRENCY, ReadyQueueError, readyQueueHelper } from '../src/index.js'
import type { ReadyItem } from '../src/index.js'

/**
 * Ready-work scheduling.
 *
 * An item starts as soon as its dependencies are done and nothing running writes where it writes,
 * within a cap — the given order breaks ties, a failure skips only what waits on it, and a deadline or
 * a stop starts nothing new while letting running work finish.
 */

const sleep = async (ms: number): Promise<void> => await new Promise(resolve => setTimeout(resolve, ms))

const item = (key: string, after: string[] = [], writes?: string[]): ReadyItem<string> =>
  ({ key, after, ...(writes != null ? { writes } : {}), value: key })

/** Work that records what ran beside what, and the most that ever ran at once. */
const tracker = (ms: (key: string) => number = () => 5, fail: string[] = []) => {
  const running = new Set<string>()
  const together: string[][] = []
  let peak = 0

  return {
    work: async (next: ReadyItem<string>): Promise<string> => {
      running.add(next.key)
      together.push([...running].sort())
      peak = Math.max(peak, running.size)
      try {
        await sleep(ms(next.key))
        if (fail.includes(next.key)) throw new Error(`${next.key} refused`)

        return `${next.value}!`
      } finally {
        running.delete(next.key)
      }
    },
    together,
    get peak() { return peak },
  }
}

describe('agent — the ready queue', () => {
  test('starts items in dependency order, the given order breaking ties, and answers in the given order', async () => {
    const work = tracker()
    const items = [item('c', ['b']), item('b', ['a']), item('d'), item('a')]

    const result = await readyQueueHelper.run(items, work.work)

    // Serial by default: `d` and `a` are ready at once, `d` was given first.
    expect(DEFAULT_READY_CONCURRENCY).toBe(1)
    expect(result.started).toEqual(['d', 'a', 'b', 'c'])
    expect(result.outcomes.map(outcome => outcome.key)).toEqual(['c', 'b', 'd', 'a'])
    expect(result.outcomes.every(outcome => outcome.status === 'done')).toBe(true)
    expect(result.outcomes[0].result).toBe('c!')
    expect(work.peak).toBe(1)
    expect(result.stopped).toBeUndefined()
  })

  test('never runs two items whose write sets overlap, and runs the rest beside them', async () => {
    const work = tracker(key => (key === 'folder' ? 30 : 5))
    const items = [
      item('folder', [], ['src/area']),
      item('file', [], ['./src/area/screen.tsx']),
      item('elsewhere', [], ['src/other']),
      item('free'),
    ]

    const result = await readyQueueHelper.run(items, work.work, { concurrency: 4 })

    expect(result.outcomes.every(outcome => outcome.status === 'done')).toBe(true)
    for (const group of work.together) {
      expect(group.includes('folder') && group.includes('file')).toBe(false)
    }
    // `file` was ready from the start; it waited for `folder` alone, while the others ran.
    expect(result.started.indexOf('file')).toBe(3)
    expect(work.peak).toBe(3)
    const file = result.outcomes.find(outcome => outcome.key === 'file')!
    expect(file.startedAt! - file.readyAt!).toBeGreaterThanOrEqual(20)
  })

  test('an item writing the whole tree runs alone', async () => {
    const work = tracker()
    const items = [item('one', [], ['a']), item('all', [], ['*']), item('two', [], ['b'])]

    await readyQueueHelper.run(items, work.work, { concurrency: 3 })

    for (const group of work.together) {
      if (group.includes('all')) expect(group).toEqual(['all'])
    }
  })

  test('an item writing the whole tree runs alone beside items that name no writes, too', async () => {
    const work = tracker(key => key === 'all' ? 20 : 5)
    const items = [item('one'), item('all', [], ['*']), item('two'), item('three', [], ['c'])]

    const result = await readyQueueHelper.run(items, work.work, { concurrency: 4 })

    expect(result.outcomes.every(outcome => outcome.status === 'done')).toBe(true)
    for (const group of work.together) {
      if (group.includes('all')) expect(group).toEqual(['all'])
    }
    // Items without writes still run beside each other.
    expect(work.together.some(group => group.length > 1 && !group.includes('all'))).toBe(true)
  })

  test('never runs more than the cap at once', async () => {
    const work = tracker(() => 10)
    const items = ['a', 'b', 'c', 'd', 'e'].map(key => item(key))

    const result = await readyQueueHelper.run(items, work.work, { concurrency: 2 })

    expect(work.peak).toBe(2)
    expect(result.started).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(result.outcomes.every(outcome => outcome.status === 'done')).toBe(true)
  })

  test('a failure skips what waits on it, transitively, and every independent item still runs', async () => {
    const work = tracker(() => 2, ['a'])
    const items = [item('c', ['b']), item('b', ['a']), item('a'), item('d')]

    const result = await readyQueueHelper.run(items, work.work, { concurrency: 2 })
    const byKey = Object.fromEntries(result.outcomes.map(outcome => [outcome.key, outcome]))

    expect(byKey.a.status).toBe('failed')
    expect(byKey.a.error?.message).toBe('a refused')
    expect(byKey.b).toMatchObject({ status: 'skipped', reason: 'dependency', blockedBy: ['a'] })
    expect(byKey.c).toMatchObject({ status: 'skipped', reason: 'dependency', blockedBy: ['b'] })
    expect(byKey.d.status).toBe('done')
    expect(result.started.sort()).toEqual(['a', 'd'])
  })

  test('a work that throws synchronously is a failed outcome, not a crash of the queue', async () => {
    const result = await readyQueueHelper.run([item('x'), item('y')], (next): Promise<string> => {
      if (next.key === 'x') throw new Error('sync')

      return Promise.resolve('fine')
    })

    expect(result.outcomes.map(outcome => outcome.status)).toEqual(['failed', 'done'])
  })

  test('past the deadline nothing new starts; running items finish and the rest are skipped', async () => {
    const work = tracker(() => 20)
    const items = ['a', 'b', 'c', 'd'].map(key => item(key))
    const seen: Array<number | undefined> = []

    const deadlineAt = Date.now() + 10
    const result = await readyQueueHelper.run(items, async (next, context) => {
      seen.push(context.deadlineAt)
      return await work.work(next)
    }, { concurrency: 2, deadlineAt })

    expect(result.stopped).toBe('deadline')
    expect(result.outcomes.map(outcome => outcome.status)).toEqual(['done', 'done', 'skipped', 'skipped'])
    expect(result.outcomes[2].reason).toBe('deadline')
    // Every piece of work is handed the same absolute deadline, to pass on.
    expect(seen).toEqual([deadlineAt, deadlineAt])
  })

  test('a stop starts nothing new', async () => {
    const stop = new AbortController()
    const result = await readyQueueHelper.run(['a', 'b', 'c'].map(key => item(key)), async next => {
      if (next.key === 'a') stop.abort()
      return next.key
    }, { stop: stop.signal })

    expect(result.stopped).toBe('stop')
    expect(result.outcomes.map(outcome => [outcome.status, outcome.reason])).toEqual([
      ['done', undefined], ['skipped', 'stop'], ['skipped', 'stop'],
    ])
  })

  test('refuses a list it cannot run, naming every fault, before anything starts', async () => {
    let ran = 0
    const items = [item('a', ['ghost']), item('a'), item('b', ['c']), item('c', ['b'])]

    const refused = await readyQueueHelper.run(items, async () => { ran++ }).catch((e: unknown) => e)

    expect(refused).toBeInstanceOf(ReadyQueueError)
    const message = (refused as Error).message
    expect(message).toContain('duplicate key "a"')
    expect(message).toContain('"a" waits on unknown "ghost"')
    expect(message).toContain('cycle')
    expect(message).toContain('"b"')
    expect(ran).toBe(0)
  })

  test('an empty list is nothing to do', async () => {
    expect(await readyQueueHelper.run([], async () => 1)).toEqual({ outcomes: [], started: [] })
  })

  test('write entries overlap on the same path or a folder holding it — never on a shared prefix', () => {
    expect(readyQueueHelper.overlaps('src/a', 'src/a')).toBe(true)
    expect(readyQueueHelper.overlaps('src/a/', './src/a/b.ts')).toBe(true)
    expect(readyQueueHelper.overlaps('src/a/b.ts', 'src/a')).toBe(true)
    expect(readyQueueHelper.overlaps('src/a', 'src/ab')).toBe(false)
    expect(readyQueueHelper.overlaps('src/a', 'src/b')).toBe(false)
    expect(readyQueueHelper.overlaps('*', 'anything')).toBe(true)
    expect(readyQueueHelper.overlaps('.', 'anything')).toBe(true)
  })
})
