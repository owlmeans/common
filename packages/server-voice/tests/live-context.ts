import { AuthenticationStage } from '@owlmeans/auth'
import type { Auth } from '@owlmeans/auth'
import { makeVoiceProtocols, VoiceLiveMessage } from '@owlmeans/common-voice'
import type { VoiceProtocols } from '@owlmeans/common-voice'
import { AppType, createService } from '@owlmeans/context'
import { openProtocol } from '@owlmeans/entrypoint'
import type { AbstractRequest, GuardService } from '@owlmeans/entrypoint'
import { route } from '@owlmeans/route'
import { appendApiServer } from '@owlmeans/server-api'
import { config, makeServerContext } from '@owlmeans/server-context'
import type { ServerConfig, ServerContext } from '@owlmeans/server-context'
import { bind } from '@owlmeans/server-entrypoint'
import { appendSocketService, createSocketMiddleware } from '@owlmeans/server-socket'
import { createBasicConnection, MessageType } from '@owlmeans/socket'
import type { AuthenticateMethod, Connection, EventMessage } from '@owlmeans/socket'
import { appendVoiceService, voiceHandlersOf, voiceLiveHandlerOf } from '../src/index.js'
import type { VoiceLiveHandlerHooks, VoiceLiveProvider, VoiceProvider, VoiceService } from '../src/index.js'

export const LIVE_GUARD = 'server-voice-live-guard'
/** The query token the guard of a guarded live route accepts. */
export const GUARD_TOKEN = 'guard-accepts-this'
/** The token the in-band authentication accepts. */
export const SOCKET_TOKEN = 'socket-accepts-this'

export interface LiveHarnessOptions {
  providers?: VoiceLiveProvider[]
  /** Recording providers — `options` reports dictation on only with one. */
  recording?: VoiceProvider[]
  hooks?: VoiceLiveHandlerHooks<any, any>
  /** Hang `live` under an unguarded socket base and authenticate in-band through `hooks.connect`. */
  inBand?: boolean
}

export interface LiveHarness {
  tree: VoiceProtocols
  voice: VoiceService
  /** The `ws://` address of the live route. */
  url: (query?: Record<string, string>) => string
  /** GET `options`, as JSON. */
  options: (query?: Record<string, string>) => Promise<Record<string, unknown>>
  close: () => Promise<void>
}

const queryOf = (request: AbstractRequest): Record<string, unknown> => (request.query ?? {}) as Record<string, unknown>

/** A guard that admits a request carrying `GUARD_TOKEN` in its query, the way a bearer guard admits a header. */
const createLiveGuard = (): GuardService => createService<GuardService>(LIVE_GUARD, {
  authenticated: async () => null,
  match: async request => queryOf(request).token != null,
  handle: async (request, response) => {
    if (queryOf(request).token !== GUARD_TOKEN) {
      return false as any
    }
    response.resolve({ token: GUARD_TOKEN, userId: 'person-1' } as Auth)

    return true as any
  },
}, service => async () => { service.initialized = true })

/**
 * The in-band authentication an application installs from `connect` (viable's `createWsAuthentication`):
 * a valid token puts the person on the socket's request; anything else closes the socket.
 */
export const inBandAuthentication = (conn: Connection, request: AbstractRequest): AuthenticateMethod => (async (
  stage: AuthenticationStage, payload: { token?: string },
) => {
  if (stage !== AuthenticationStage.Authenticate || payload?.token !== SOCKET_TOKEN) {
    await conn.close()

    return [AuthenticationStage.Error, null]
  }
  request.auth = { token: SOCKET_TOKEN, userId: 'person-2' } as Auth

  return [AuthenticationStage.Authenticated, true]
}) as AuthenticateMethod

/**
 * A real server context wired the way `@owlmeans/server-app` wires one — the API server, the socket
 * service and its middleware — with a voice host holding `providers`, the voice tree's HTTP handlers
 * and its live socket, on an ephemeral port.
 */
export const makeLiveHarness = async (label: string, opts: LiveHarnessOptions = {}): Promise<LiveHarness> => {
  const service = `server-voice-live-${label}`
  const context = makeServerContext(config<ServerConfig>(service, {
    services: { [service]: { service, type: AppType.Backend, host: '127.0.0.1', port: 0, default: true } },
  } as Partial<ServerConfig>)) as ServerContext<ServerConfig>
  const served = appendApiServer(context)
  appendSocketService(context as any)
  context.registerMiddleware(createSocketMiddleware())
  context.registerService(createLiveGuard())
  const voice = appendVoiceService(context)
  for (const provider of opts.providers ?? []) {
    voice.registerLive(provider)
  }
  for (const provider of opts.recording ?? []) {
    voice.register(provider)
  }
  const socketBase = openProtocol(route(`voice-live-${label}:update`, '/update'))
  const tree = makeVoiceProtocols({
    alias: `voice-live-${label}`, path: '/voice', guards: LIVE_GUARD, ...(opts.inBand === true ? { socketBase } : {}),
  })
  const hooks = opts.hooks ?? {}
  context.registerEntrypoints([
    ...voiceHandlersOf(tree, hooks).serve(),
    ...(opts.inBand === true ? [bind(socketBase)] : []),
    bind(tree.live, voiceLiveHandlerOf(tree, hooks)),
  ])
  context.configure()
  await context.init()
  const server = served.getApiServer().server
  await server.listen({ port: 0, host: '127.0.0.1' })
  const address = server.server.address()
  const port = typeof address === 'object' && address != null ? address.port : 0
  const path = opts.inBand === true ? '/update/voice/live' : '/voice/live'

  return {
    tree,
    voice,
    url: query => `ws://127.0.0.1:${port}${path}${query != null ? `?${new URLSearchParams(query)}` : ''}`,
    options: async (query = { token: GUARD_TOKEN }) =>
      await (await fetch(`http://127.0.0.1:${port}/voice?${new URLSearchParams(query)}`)).json() as Record<string, unknown>,
    close: async () => { await server.close() },
  }
}

export interface LiveFrame {
  event: string
  payload: any
}

export interface LiveClient {
  connection: Connection
  socket: WebSocket
  /** Every voice frame the server sent, in order. */
  frames: LiveFrame[]
  opened: Promise<boolean>
  closed: Promise<number>
  send: (event: VoiceLiveMessage, payload?: unknown) => Promise<void>
  /** Send `bytes` of silence as frames of at most `frame` bytes. */
  stream: (bytes: number, frame?: number) => Promise<void>
  /** The frames of one event. */
  of: (event: VoiceLiveMessage) => LiveFrame[]
  close: () => void
}

/** A plain WebSocket under the shared connection model — the browser side of a live session. */
export const connectLive = (url: string): LiveClient => {
  const ws = new WebSocket(url)
  const frames: LiveFrame[] = []
  const model = createBasicConnection()
  model.send = async message => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(typeof message === 'string' ? message : JSON.stringify(message))
    }
  }
  model.close = async () => { ws.close() }
  model.authenticate = (async () => []) as unknown as AuthenticateMethod
  for (const event of Object.values(VoiceLiveMessage)) {
    model.observe(event, async (message: EventMessage<unknown>) => { frames.push({ event, payload: message.payload }) })
  }
  ws.addEventListener('message', event => {
    void model.receive(typeof event.data === 'string' ? event.data : String(event.data)).catch(() => undefined)
  })
  const opened = new Promise<boolean>(resolve => {
    ws.addEventListener('open', () => resolve(true))
    ws.addEventListener('close', () => resolve(false))
  })
  const closed = new Promise<number>(resolve => {
    ws.addEventListener('close', event => {
      const msg: EventMessage<{ code: number }> = { type: MessageType.System, event: 'close', payload: { code: event.code } }
      void Promise.all(model.getListeners().map(async listener => await listener(msg)))
      resolve(event.code)
    })
  })

  const send: LiveClient['send'] = async (event, payload = {}) => { await model.notify(event, payload) }

  const stream: LiveClient['stream'] = async (bytes, frame = 4800) => {
    for (let sent = 0; sent < bytes; sent += frame) {
      const size = Math.min(frame, bytes - sent)
      await send(VoiceLiveMessage.Audio, { audio: Buffer.alloc(size, 1).toString('base64') })
    }
  }

  return {
    connection: model, socket: ws, frames, opened, closed, send, stream,
    of: event => frames.filter(frame => frame.event === event),
    close: () => { ws.close() },
  }
}

/** Wait until `predicate` holds, or fail after `timeout` ms. */
export const until = async (predicate: () => boolean, timeout: number = 3_000): Promise<void> => {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > timeout) {
      throw new Error('Condition not reached in time')
    }
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

/** Let in-flight frames land. */
export const settleDown = async (ms: number = 60): Promise<void> => { await new Promise(resolve => setTimeout(resolve, ms)) }
