import { afterAll, describe, expect, test } from 'bun:test'
import { gate, makeSuite, TEARDOWN_TIMEOUT } from './context.js'
import type { TestRecord } from './context.js'

/**
 * A stream tailed without a group.
 *
 * The reader waits in rounds, and an entry written while no round is waiting — between two of them,
 * or before the first — is as new to it as any other. Each round is held back here, so the entries
 * of these tests are written exactly then.
 */
describe('@owlmeans/redis — a stream tailed from now', () => {
  if (gate.skip) {
    test.skip(gate.reason ?? 'redis gate closed', () => { })
    return
  }

  const suite = makeSuite('stream')

  afterAll(async () => {
    await suite.teardown()
  }, TEARDOWN_TIMEOUT)

  /** The reader blocks its connection, so the writer has one of its own. */
  const boot = async (heldMs: number) => {
    const [{ resource: reader }, { resource: writer }] = [await suite.boot('tailed'), await suite.boot('tailed')]
    const { client } = reader.db
    const xread = client.xread.bind(client) as (...args: unknown[]) => Promise<unknown>
    client.xread = (async (...args: unknown[]) => {
      await Bun.sleep(heldMs)

      return await xread(...args)
    }) as never

    return { reader, writer }
  }

  const written = (id: string): TestRecord => ({ id, value: id })

  test('an entry written before the first round is delivered, one from before the start is not', async () => {
    const { reader, writer } = await boot(300)
    await writer.stream('first', written('old'))
    const next = reader.consume('first', { block: 100 }).next()
    await Bun.sleep(150)
    await writer.stream('first', written('new'))

    expect((await next).value).toEqual(written('new'))
  })

  test('an entry written between two rounds is delivered, on a stream that began empty', async () => {
    const { reader, writer } = await boot(200)
    const tail = reader.consume('between', { block: 50 })
    const next = tail.next()
    // The first round ends empty at ~250 ms, the second one waits from ~450 ms on.
    await Bun.sleep(350)
    await writer.stream('between', written('a'))
    await writer.stream('between', written('b'))

    expect((await next).value).toEqual(written('a'))
    expect((await tail.next()).value).toEqual(written('b'))
  })
})
