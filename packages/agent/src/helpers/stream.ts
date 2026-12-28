import { AGENT_CALL_STALLED } from '../consts.js'
import type { StreamHelper } from './stream/types.js'

export const createStreamHelper = (): StreamHelper => {
  async function* guarded<T>(
    start: (signal: AbortSignal) => Promise<AsyncIterable<T>>, idleMs: number,
  ): AsyncGenerator<T> {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let stall: (error: Error) => void = () => {}
    const idle = new Promise<never>((_resolve, reject) => { stall = reject })
    // It may fire while nobody waits on it — its reader is busy with a chunk.
    idle.catch(() => undefined)
    const disarm = (): void => { clearTimeout(timer) }
    const arm = (): void => {
      disarm()
      if (idleMs > 0) {
        timer = setTimeout(() => {
          stall(new Error(`${AGENT_CALL_STALLED}: no chunk for ${idleMs} ms`))
          controller.abort()
        }, idleMs)
      }
    }

    let iterator: AsyncIterator<T> | undefined
    let ended = false
    arm()
    try {
      const starting = Promise.resolve().then(async () => await start(controller.signal))
      // Cut while it starts, it may still fail afterwards: nobody waits for it then.
      starting.catch(() => undefined)
      iterator = (await Promise.race([starting, idle]))[Symbol.asyncIterator]()
      for (;;) {
        const reading = Promise.resolve().then(async () => await iterator!.next())
        reading.catch(() => undefined)
        const next = await Promise.race([reading, idle])
        if (next.done === true) {
          ended = true

          return
        }
        disarm()
        yield next.value
        arm()
      }
    } finally {
      disarm()
      if (!ended) {
        controller.abort()
        // A cancelled stream may itself never settle: asked to close, never waited for.
        try { void Promise.resolve(iterator?.return?.()).catch(() => undefined) } catch { /* closing is best effort */ }
      }
    }
  }

  return { guarded }
}

export const streamHelper = createStreamHelper()
