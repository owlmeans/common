import { afterEach, describe, expect, test } from 'bun:test'
import net from 'node:net'

import { createLocalServer } from '../src/run/serve.js'
import type { LocalServer } from '../src/run/types.js'

/**
 * The local web server in front of an app's api — the one a `run` and every hermetic test stack serve the browser
 * from — carries a connection upgrade as it carries a request: a socket the app opens under an api's path reaches
 * that api, by mount in a project of several apps, and `close` ends the sockets still open. Without it a page's
 * requests worked while its sockets hung, and the app waited out its reconnect budget on every write that listens
 * for its commit (fifteen seconds a write in each browser test).
 */
interface Api { port: number, stop: () => void }

const stops: Array<() => void | Promise<void>> = []
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop()
})

const apiOf = (name: string): Api => {
  const server = Bun.serve({
    port: 0, hostname: '127.0.0.1',
    fetch(req, self) {
      const url = new URL(req.url)
      if (url.pathname.endsWith('/socket') && self.upgrade(req, { data: { path: url.pathname, host: req.headers.get('host') } })) return undefined

      return Response.json({ api: name, path: url.pathname })
    },
    websocket: {
      message(ws, message) {
        const data = ws.data as { path: string, host: string | null }
        ws.send(JSON.stringify({ api: name, path: data.path, host: data.host, echo: String(message) }))
      },
    },
  })
  stops.push(() => { server.stop(true) })

  return { port: server.port as number, stop: () => { server.stop(true) } }
}

const freePort = async (): Promise<number> => await new Promise((resolve, reject) => {
  const probe = net.createServer()
  probe.once('error', reject)
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address() as net.AddressInfo
    probe.close(() => resolve(port))
  })
})

const webOf = async (options: Parameters<typeof createLocalServer>[1]): Promise<{ web: LocalServer, port: number }> => {
  const web = createLocalServer(() => '/nonexistent-web-dir', options)
  const port = await freePort()
  await web.listen(port)
  stops.push(async () => { await web.close() })

  return { web, port }
}

/** One message sent over a socket and its answer; `closed`, `error` or `timeout` when none came. */
const ask = async (url: string, hold = false): Promise<{ answer: string, socket: WebSocket }> => await new Promise(resolve => {
  const socket = new WebSocket(url)
  const timer = setTimeout(() => { resolve({ answer: 'timeout', socket }); socket.close() }, 3_000)
  const done = (answer: string): void => {
    clearTimeout(timer)
    resolve({ answer, socket })
    if (!hold) socket.close()
  }
  socket.onopen = () => { socket.send('hi') }
  socket.onmessage = event => { done(String(event.data)) }
  socket.onerror = () => { done('error') }
  socket.onclose = () => { done('closed') }
})

describe('viable-sdk — the local server carries sockets to the api', () => {
  test('a socket under /api reaches the api, the request beside it as before', async () => {
    const api = apiOf('main')
    const { port } = await webOf({ apiPort: api.port })

    expect(await (await fetch(`http://127.0.0.1:${port}/api/health`)).json()).toEqual({ api: 'main', path: '/api/health' })
    const { answer } = await ask(`ws://127.0.0.1:${port}/api/updates/socket`)
    // The api answers the upgrade itself, addressed as every proxied request is.
    expect(JSON.parse(answer)).toEqual({ api: 'main', path: '/api/updates/socket', host: `127.0.0.1:${api.port}`, echo: 'hi' })
  })

  test('in a project of several apps a socket reaches the api of its mount; one outside any api is closed', async () => {
    const main = apiOf('main')
    const admin = apiOf('admin')
    const { port } = await webOf({
      apps: [
        { name: 'main', mount: '', apiPort: main.port, webDir: () => '/nonexistent-web-dir' },
        { name: 'admin', mount: 'admin', apiPort: admin.port, webDir: () => '/nonexistent-web-dir' },
      ],
    })

    expect(JSON.parse((await ask(`ws://127.0.0.1:${port}/admin/api/socket`)).answer)).toMatchObject({ api: 'admin', path: '/admin/api/socket' })
    expect(JSON.parse((await ask(`ws://127.0.0.1:${port}/api/socket`)).answer)).toMatchObject({ api: 'main', path: '/api/socket' })
    // A page's own path has no socket behind it: refused at once, never left hanging.
    expect(['error', 'closed']).toContain((await ask(`ws://127.0.0.1:${port}/admin/socket`)).answer)
  })

  test('close ends the sockets still open — a stack coming down never waits for a page', async () => {
    const api = apiOf('main')
    const { web, port } = await webOf({ apiPort: api.port })
    const { answer, socket } = await ask(`ws://127.0.0.1:${port}/api/socket`, true)
    expect(JSON.parse(answer)).toMatchObject({ echo: 'hi' })
    const closed = new Promise<void>(resolve => { socket.onclose = () => { resolve() } })

    const started = Date.now()
    await web.close()
    await closed
    expect(Date.now() - started).toBeLessThan(2_000)
    expect(socket.readyState).toBe(WebSocket.CLOSED)
  })
})
