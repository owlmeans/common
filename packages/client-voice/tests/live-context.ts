import type { AddressInfo } from 'node:net'
import { AuthenticationStage } from '@owlmeans/auth'
import type { Auth } from '@owlmeans/auth'
import { makeVoiceProtocols } from '@owlmeans/common-voice'
import type { VoiceProtocols, VoiceTranscript } from '@owlmeans/common-voice'
import { appendApiClient } from '@owlmeans/api'
import { makeClientContext } from '@owlmeans/client-context'
import type { ClientConfig, ClientContext } from '@owlmeans/client-context'
import { bindAll } from '@owlmeans/client-entrypoint'
import { appendSocketStatus } from '@owlmeans/client-socket'
import type { SocketStatusServiceAppend } from '@owlmeans/client-socket'
import { AppType } from '@owlmeans/context'
import { appendApiServer } from '@owlmeans/server-api'
import { config, makeServerContext } from '@owlmeans/server-context'
import type { ServerConfig, ServerContext } from '@owlmeans/server-context'
import { bind } from '@owlmeans/server-entrypoint'
import { appendSocketService, createSocketMiddleware } from '@owlmeans/server-socket'
import { appendVoiceService, makeStaticVoiceLiveProvider, voiceHandlersOf, voiceLiveHandlerOf } from '@owlmeans/server-voice'
import type { StaticVoiceLiveProvider, StaticVoiceLiveProviderOptions, VoiceLiveHandlerHooks, VoiceOutcome } from '@owlmeans/server-voice'
import type { AuthenticateMethod } from '@owlmeans/socket'
import { makeVoiceLiveClient } from '../src/index.js'
import type {
  VoiceLiveChannel, VoiceLiveChannelOptions, VoiceLiveClient, VoiceLiveClientOptions, VoiceStreamer,
} from '../src/index.js'

/** The token the service's in-band authentication accepts. */
export const LIVE_TOKEN = 'live-token'

export interface VoiceLiveHarness {
  live: (options?: VoiceLiveClientOptions) => VoiceLiveClient
  /** The client context, with client-socket's shared socket status registered (what a reload dialog reads). */
  client: ClientContext<ClientConfig> & SocketStatusServiceAppend
  tree: VoiceProtocols
  provider: StaticVoiceLiveProvider
  settled: VoiceOutcome[]
  /** What `admit` throws next, once. */
  refuse: { next: Error | null }
  close: () => Promise<void>
}

/**
 * A real live voice service (`@owlmeans/server-voice`'s socket handler over its static live provider,
 * at most 3 s, in-band authentication as the platform does it) and a client context whose live client
 * is under test.
 */
export const makeVoiceLiveHarness = async (
  label: string, provider: Omit<StaticVoiceLiveProviderOptions, 'id'> = { text: ' Live words ', deltas: ['Live', ' words'] },
): Promise<VoiceLiveHarness> => {
  const serviceName = `client-voice-live-server-${label}`
  const tree = makeVoiceProtocols({ alias: `client-voice-live-${label}`, path: '/voice' })
  const live = makeStaticVoiceLiveProvider(provider)
  const settled: VoiceOutcome[] = []
  const refuse: { next: Error | null } = { next: null }

  const context = makeServerContext(config<ServerConfig>(serviceName, {
    services: { [serviceName]: { service: serviceName, type: AppType.Backend, host: '127.0.0.1', default: true } },
  } as Partial<ServerConfig>)) as ServerContext<ServerConfig>
  const served = appendApiServer(context)
  appendSocketService(context as any)
  context.registerMiddleware(createSocketMiddleware())
  appendVoiceService(context).registerLive(live)
  const hooks: VoiceLiveHandlerHooks<null> = {
    limits: { maxSeconds: 3, idleMs: 2_000 },
    connect: (conn, request) => {
      conn.authenticate = (async (stage: AuthenticationStage, payload: { token?: string }) => {
        if (stage !== AuthenticationStage.Authenticate || payload?.token !== LIVE_TOKEN) {
          await conn.close()
          return [AuthenticationStage.Error, null]
        }
        request.auth = { token: LIVE_TOKEN, userId: 'person-1' } as Auth
        return [AuthenticationStage.Authenticated, true]
      }) as AuthenticateMethod
    },
    admit: async () => {
      const refusal = refuse.next
      refuse.next = null
      if (refusal != null) throw refusal
      return null
    },
    settle: async (_request, _admission, outcome) => { settled.push(outcome) },
  }
  // The tree's HTTP handlers register its base, the parent the socket route hangs under.
  context.registerEntrypoints([...voiceHandlersOf(tree, hooks).serve(), bind(tree.live, voiceLiveHandlerOf(tree, hooks))])
  context.configure()
  await context.init()
  const server = served.getApiServer().server
  await server.listen({ port: 0, host: '127.0.0.1' })
  const port = (server.server.address() as AddressInfo).port

  const client = makeClientContext({
    service: `client-voice-live-${label}`, type: AppType.Backend, layer: undefined, ready: false,
    services: { [serviceName]: { service: serviceName, type: AppType.Backend, host: '127.0.0.1', port, default: true } },
    security: { unsecure: true },
  } as unknown as ClientConfig) as ClientContext<ClientConfig>
  appendApiClient(client)
  const watched = appendSocketStatus(client as any) as unknown as ClientContext<ClientConfig> & SocketStatusServiceAppend
  client.registerEntrypoints(bindAll(tree))
  client.configure()
  await client.init()

  return {
    live: options => makeVoiceLiveClient(client, tree, options),
    client: watched, tree,
    provider: live, settled, refuse,
    close: async () => { await server.close() },
  }
}

/** A streamer the dictation drives: it hands every `push` to the dictation's chunk sink. */
export interface ScriptedStreamer extends VoiceStreamer {
  readonly calls: string[]
  /** Hand a frame to the running stream. */
  push: (pcm: Uint8Array) => void
  /** What `start` throws, once. */
  refuse: Error | null
  elapsed: number
  /** Whether `supported` answers yes. */
  available: boolean
}

export const makeScriptedStreamer = (): ScriptedStreamer => {
  let sink: ((pcm: Uint8Array) => void) | null = null
  const streamer: ScriptedStreamer = {
    calls: [],
    refuse: null,
    elapsed: 0,
    available: true,
    supported: () => streamer.available,
    start: async onChunk => {
      streamer.calls.push('start')
      if (streamer.refuse != null) {
        const refusal = streamer.refuse
        streamer.refuse = null
        throw refusal
      }
      sink = onChunk
    },
    stop: async () => {
      streamer.calls.push('stop')
      // The last partial frame goes out before the microphone is released.
      sink?.(new Uint8Array(2))
      sink = null
    },
    cancel: () => { streamer.calls.push('cancel'); sink = null },
    level: () => 0.25,
    elapsedMs: () => streamer.elapsed,
    push: pcm => { sink?.(pcm) },
  }

  return streamer
}

/** A live channel scripted by the test: it records frames and settles when told. */
export interface ScriptedChannel extends VoiceLiveChannel {
  readonly frames: Uint8Array[]
  readonly calls: string[]
  /** The options the channel was opened with. */
  opened: VoiceLiveChannelOptions | null
  /** Settle the result: a transcript, or a failure. */
  finish: (outcome: { transcript: VoiceTranscript } | { error: Error }) => void
}

/** A live client opening one scripted channel per `open`; `refuse` makes the next open fail. */
export const makeScriptedLiveClient = (maxSeconds: number = 60): VoiceLiveClient & {
  channels: ScriptedChannel[], refuse: Error | null, answer: VoiceTranscript,
} => {
  const self = {
    channels: [] as ScriptedChannel[],
    refuse: null as Error | null,
    answer: { text: ' Spoken live ', seconds: 2 } as VoiceTranscript,
    open: async (options: VoiceLiveChannelOptions): Promise<VoiceLiveChannel> => {
      if (self.refuse != null) {
        const refusal = self.refuse
        self.refuse = null
        throw refusal
      }
      let resolve: (transcript: VoiceTranscript) => void = () => undefined
      let reject: (error: Error) => void = () => undefined
      const result = new Promise<VoiceTranscript>((ok, fail) => { resolve = ok; reject = fail })
      result.catch(() => undefined)
      let settled = false
      const finish: ScriptedChannel['finish'] = outcome => {
        if (settled) return
        settled = true
        if ('error' in outcome) reject(outcome.error)
        else resolve(outcome.transcript)
      }
      const channel: ScriptedChannel = {
        maxSeconds, result, frames: [], calls: [], opened: options, finish,
        send: pcm => { channel.frames.push(pcm) },
        stop: async () => { channel.calls.push('stop'); finish({ transcript: self.answer }); return await result },
        cancel: () => { channel.calls.push('cancel'); finish({ error: new Error('cancelled') }) },
      }
      self.channels.push(channel)

      return channel
    },
  }

  return self
}
