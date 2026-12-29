import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { QueueEvents } from 'bullmq'
import { gate, makeSuite, pause } from './context.js'

/**
 * The first wait of a process, against a job that ends while its events reader is still starting.
 *
 * bullmq reports the reader ready when its CONNECTION is, reads the job's state once and leaves the
 * rest to the stream. The reader's first read is held back here, so the job ends in between — the
 * order a fast worker produces by itself now and then.
 */
describe('@owlmeans/redis-queue — a job that ends while the wait starts', () => {
  if (gate.skip) {
    test.skip(gate.reason ?? 'redis gate closed', () => { })
    return
  }

  const suite = makeSuite('wait')
  const reader = QueueEvents.prototype as unknown as { consumeEvents: () => Promise<void> }
  const consumeEvents = reader.consumeEvents

  beforeAll(() => {
    reader.consumeEvents = async function (this: unknown) {
      await pause(600)
      await consumeEvents.call(this)
    }
  })

  afterAll(async () => {
    reader.consumeEvents = consumeEvents
    await suite.teardown()
  })

  const boot = async () => await suite.boot({
    queues: [{ name: 'fresh', jobs: ['quick'] }, { name: 'used', jobs: ['quick', 'broken'] }],
    listen: ['fresh', 'used'],
    setup: context => {
      const worker = context.service<{ process: (queue: string, name: string, run: () => Promise<unknown>) => void }>('queue')
      worker.process('fresh', 'quick', async () => { await pause(150); return 'ended' })
      worker.process('used', 'quick', async () => { await pause(150); return 'ended' })
      worker.process('used', 'broken', async () => { await pause(150); throw new Error('it broke') })
    },
  })

  test('its value is delivered on a queue that never had an event', async () => {
    const { jobs } = await boot()
    const queue = jobs<object, string>('fresh')
    const { id } = await queue.create({ name: 'quick', data: {} })

    expect(await queue.wait(id!, { timeout: 4_000 })).toBe('ended')
  })

  test('its failure is delivered on a queue with a history', async () => {
    const { jobs } = await boot()
    const queue = jobs<object, string>('used')
    await queue.create({ name: 'quick', data: {} })
    await pause(500)
    const { id } = await queue.create({ name: 'broken', data: {}, opts: { attempts: 1 } })

    await expect(queue.wait(id!, { timeout: 4_000 })).rejects.toThrow(/it broke/)
  })
})
