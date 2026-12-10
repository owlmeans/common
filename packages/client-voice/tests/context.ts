import type { AddressInfo } from 'node:net'
import { makeVoiceProtocols, VoiceTooLongError } from '@owlmeans/common-voice'
import type { VoiceTranscript } from '@owlmeans/common-voice'
import { appendApiClient } from '@owlmeans/api'
import { makeClientContext } from '@owlmeans/client-context'
import type { ClientConfig, ClientContext } from '@owlmeans/client-context'
import { bindAll } from '@owlmeans/client-entrypoint'
import { AppType } from '@owlmeans/context'
import { appendApiServer } from '@owlmeans/server-api'
import { config, makeServerContext } from '@owlmeans/server-context'
import type { ServerConfig, ServerContext } from '@owlmeans/server-context'
import { appendVoiceService, makeStaticVoiceProvider, voiceHandlersOf } from '@owlmeans/server-voice'
import type { StaticVoiceProvider, VoiceOutcome } from '@owlmeans/server-voice'
import { makeVoiceClient } from '../src/index.js'
import type { VoiceClient, VoiceRecorder, VoiceRecording } from '../src/index.js'

export interface VoiceClientHarness {
  voice: VoiceClient
  provider: StaticVoiceProvider
  settled: VoiceOutcome[]
  close: () => Promise<void>
}

/** A WebM head padded to `size` bytes — what the service's container check accepts as `audio/webm`. */
export const webm = (size: number): Uint8Array => {
  const bytes = new Uint8Array(size).fill(0x22)
  bytes.set([0x1a, 0x45, 0xdf, 0xa3], 0)

  return bytes
}

/** A finished recording of `bytes` (a WebM head) and `seconds`. */
export const recordingOf = (bytes: number, seconds: number, type: string = 'audio/webm;codecs=opus'): VoiceRecording => ({
  blob: new Blob([webm(bytes) as Uint8Array<ArrayBuffer>], { type }), type, seconds, bytes,
})

/**
 * A real voice service over HTTP (`@owlmeans/server-voice` with its static provider, at most 10 s)
 * and a client context calling it through the client under test.
 */
export const makeVoiceClientHarness = async (label: string, text: string = 'Hello there'): Promise<VoiceClientHarness> => {
  const serviceName = `client-voice-server-${label}`
  const tree = makeVoiceProtocols({ alias: `client-voice-${label}`, path: '/voice' })
  const provider = makeStaticVoiceProvider({ text, language: 'en' })
  const settled: VoiceOutcome[] = []

  const context = makeServerContext(config<ServerConfig>(serviceName, {
    services: { [serviceName]: { service: serviceName, type: AppType.Backend, host: '127.0.0.1', default: true } },
  } as Partial<ServerConfig>)) as ServerContext<ServerConfig>
  const served = appendApiServer(context)
  appendVoiceService(context).register(provider)
  context.registerEntrypoints(voiceHandlersOf(tree, {
    limits: { maxSeconds: 10 },
    settle: async (_request, _admission, outcome) => { settled.push(outcome) },
  }).serve())
  context.configure()
  await context.init()
  const server = served.getApiServer().server
  await server.listen({ port: 0, host: '127.0.0.1' })
  const port = (server.server.address() as AddressInfo).port

  const client = makeClientContext({
    service: `client-voice-${label}`, type: AppType.Backend, layer: undefined, ready: false,
    services: { [serviceName]: { service: serviceName, type: AppType.Backend, host: '127.0.0.1', port, default: true } },
    security: { unsecure: true },
  } as unknown as ClientConfig) as ClientContext<ClientConfig>
  appendApiClient(client)
  client.registerEntrypoints(bindAll(tree))
  client.configure()
  await client.init()

  return { voice: makeVoiceClient(client, tree), provider, settled, close: async () => { await server.close() } }
}

/** A recorder the dictation drives — the platform seam, answering what the spec tells it. */
export interface ScriptedRecorder extends VoiceRecorder {
  /** Calls in order: `start`, `stop`, `cancel`. */
  readonly calls: string[]
  /** Milliseconds `elapsedMs` answers. */
  elapsed: number
  /** What `start` throws, once. */
  refuse: Error | null
  /** What `stop` answers. */
  next: VoiceRecording
  /** Makes `start` wait until `release()`. */
  hold: () => void
  release: () => void
}

export const makeScriptedRecorder = (supported: boolean = true): ScriptedRecorder => {
  let held: (() => void) | null = null
  let gate: Promise<void> | null = null
  let active = false
  const recorder: ScriptedRecorder = {
    calls: [],
    elapsed: 0,
    refuse: null,
    next: recordingOf(4_000, 2),
    supported: () => supported,
    start: async () => {
      recorder.calls.push('start')
      if (gate != null) await gate
      if (recorder.refuse != null) {
        const refusal = recorder.refuse
        recorder.refuse = null
        throw refusal
      }
      active = true
    },
    stop: async () => { recorder.calls.push('stop'); active = false; return recorder.next },
    cancel: () => { recorder.calls.push('cancel'); active = false },
    level: () => 0.5,
    elapsedMs: () => recorder.elapsed,
    get recording() { return active },
    hold: () => { gate = new Promise(resolve => { held = resolve }) },
    release: () => { held?.(); gate = null },
  }

  return recorder
}

/** A client the dictation sends through — answering a scripted transcript or a refusal. */
export const makeScriptedClient = (answer: () => Promise<VoiceTranscript>): VoiceClient & { sent: VoiceRecording[] } => {
  const sent: VoiceRecording[] = []

  return {
    sent,
    options: async () => ({ enabled: true, maxSeconds: 10, maxBytes: 1024 * 1024, types: ['audio/webm'] }),
    transcribe: async recording => { sent.push(recording); return await answer() },
  }
}

export const tooLong = (): Promise<VoiceTranscript> => Promise.reject(new VoiceTooLongError('seconds:10'))
