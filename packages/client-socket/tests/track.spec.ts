import { afterEach, describe, expect, test } from 'bun:test'
import type { Server } from 'bun'
import { socketClientHelper } from '../src/helper.js'
import { appendSocketStatus } from '../src/status.js'
import type { SocketConnectionState } from '../src/types.js'
import { SocketSystemEvent } from '@owlmeans/socket'
import type { Connection, EventMessage } from '@owlmeans/socket'
import { makeTestContext } from './context.js'
import type { Config } from '../src/types.js'

/**
 * `track` decides whether a connection reports into the shared socket status (what web-panel's
 * `SocketReloadDialog` reads). Real `Bun.serve` WebSocket servers, the real carrier and the real
 * status service — the default (tracked) and the detached mode side by side.
 */
let server: Server<undefined> | null = null

const startServer = (port: number): Server<undefined> => {
  server = Bun.serve({
    port,
    fetch(req, srv) {
      if (srv.upgrade(req)) return undefined
      return new Response('upgrade failed', { status: 400 })
    },
    // Answers a heartbeat ping like `server-socket` and echoes every other frame.
    websocket: {
      open() { },
      message(ws, data) {
        if (typeof data === 'string' && data.includes('"type":"ping"')) {
          ws.send(JSON.stringify({ type: 'pong' }))
          return
        }
        ws.send(data)
      },
      close() { },
    },
  })
  return server
}

const stopServer = () => {
  server?.stop(true)
  server = null
}

afterEach(() => {
  stopServer()
})

const waitFor = async (check: () => boolean, timeout: number, step = 20): Promise<void> => {
  const startedAt = Date.now()
  while (!check()) {
    if (Date.now() - startedAt > timeout) {
      throw new Error('waitFor: condition never became true')
    }
    await Bun.sleep(step)
  }
}

const systemEvents = (connection: Connection): string[] => {
  const seen: string[] = []
  connection.listen(async message => {
    if (typeof message === 'object' && (message as EventMessage<unknown>).type === 'system') {
      seen.push((message as EventMessage<unknown>).event)
    }
  })
  return seen
}

/** A context with the status service registered and initialized, and every state it reported. */
const statusContext = async (socket?: Config['socket']) => {
  const ctx = appendSocketStatus(makeTestContext(socket))
  ctx.configure()
  await ctx.init()
  const heard: SocketConnectionState[] = []
  ctx.socketStatus().subscribe(state => { heard.push(state) })

  return { ctx, heard }
}

describe('@owlmeans/client-socket — track', () => {
  test('by default a refused connection reports lost, with reconnect: false too', async () => {
    const { ctx, heard } = await statusContext()

    await expect(socketClientHelper.connect(() => 'ws://127.0.0.1:1', ctx, { reconnect: false })).rejects.toBeTruthy()

    expect(ctx.socketStatus().state()).toBe('lost')
    expect(heard).toEqual(['lost'])
  }, 5_000)

  test('track: false — a refused connection never reaches the shared status', async () => {
    const { ctx, heard } = await statusContext({ reconnect: { minDelay: 20, maxDelay: 40, budget: 200 } })

    await expect(socketClientHelper.connect(() => 'ws://127.0.0.1:1', ctx, { reconnect: false, track: false }))
      .rejects.toBeTruthy()
    // Retrying with the budget too: every attempt and the give-up stay outside the status.
    await expect(socketClientHelper.connect(() => 'ws://127.0.0.1:1', ctx, { track: false })).rejects.toBeTruthy()

    expect(ctx.socketStatus().state()).toBe('online')
    expect(heard).toEqual([])
    // Nothing lost, so a retry has nothing to revive and tells nobody.
    expect(ctx.socketStatus().retry()).toBe(false)
  }, 5_000)

  test('track: false — messages, a server drop and close work the same, and the status never moves', async () => {
    const initial = startServer(0)
    const { ctx, heard } = await statusContext()

    const connection = await socketClientHelper.connect(
      () => `ws://localhost:${initial.port}`, ctx, { reconnect: false, track: false }
    )
    const events = systemEvents(connection)
    let observed = 0
    connection.observe('probe', async () => { observed += 1 })

    await connection.notify('probe', {})
    await waitFor(() => observed === 1, 1_000)

    // The server goes away: the one-shot connection ends with its close frame — never `lost`.
    stopServer()
    await waitFor(() => events.includes(SocketSystemEvent.Close), 2_000)
    expect(events).not.toContain(SocketSystemEvent.Lost)
    expect(ctx.socketStatus().state()).toBe('online')

    await connection.close()
    expect(heard).toEqual([])
  }, 5_000)

  test('the same server drop on a tracked connection reports lost until it is closed', async () => {
    const initial = startServer(0)
    const { ctx, heard } = await statusContext()

    const connection = await socketClientHelper.connect(() => `ws://localhost:${initial.port}`, ctx, { reconnect: false })
    const events = systemEvents(connection)

    stopServer()
    await waitFor(() => events.includes(SocketSystemEvent.Close), 2_000)
    expect(ctx.socketStatus().state()).toBe('lost')

    await connection.close()
    expect(ctx.socketStatus().state()).toBe('online')
    expect(heard).toEqual(['lost', 'online'])
  }, 5_000)

  test('track: false — a reconnecting connection retries on the same model without reporting', async () => {
    const initial = startServer(0)
    const port = initial.port!
    const { ctx, heard } = await statusContext({ reconnect: { minDelay: 50, maxDelay: 150, stableAfter: 200, budget: 30_000 } })

    const connection = await socketClientHelper.connect(() => `ws://localhost:${port}`, ctx, { track: false })
    const events = systemEvents(connection)
    let observed = 0
    connection.observe('probe', async () => { observed += 1 })

    stopServer()
    await waitFor(() => events.includes(SocketSystemEvent.Reconnecting), 2_000)
    expect(ctx.socketStatus().state()).toBe('online')

    startServer(port)
    await waitFor(() => events.includes(SocketSystemEvent.Reconnected), 5_000)
    await connection.notify('probe', {})
    await waitFor(() => observed === 1, 1_000)

    await connection.close()
    expect(heard).toEqual([])
  }, 10_000)
})
