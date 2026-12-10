import type { AddressInfo } from 'node:net'
import { makeVoiceProtocols } from '@owlmeans/common-voice'
import type { VoiceProtocols } from '@owlmeans/common-voice'
import { AppType } from '@owlmeans/context'
import { appendApiServer } from '@owlmeans/server-api'
import { config, makeServerContext } from '@owlmeans/server-context'
import type { ServerConfig, ServerContext } from '@owlmeans/server-context'
import { appendVoiceService, voiceHandlersOf } from '../src/index.js'
import type { VoiceHandlerHooks, VoiceProvider, VoiceService } from '../src/index.js'

export interface VoiceHarnessOptions {
  providers?: VoiceProvider[]
  hooks?: VoiceHandlerHooks<any, any>
  /** The route's own ceiling (`makeVoiceProtocols({ maxBytes })`). */
  maxBytes?: number
  /** Leave the voice host out of the context entirely. */
  noHost?: boolean
}

export interface VoiceHarness {
  base: string
  tree: VoiceProtocols
  voice: VoiceService | null
  /** POST a recording to `transcribe`. */
  post: (bytes: Uint8Array, type: string, query?: Record<string, string | number>) => Promise<Response>
  /** GET `options`. */
  options: () => Promise<Response>
  close: () => Promise<void>
}

/** The smallest valid head of each container, padded to `size` bytes. */
export const recording = (container: 'webm' | 'ogg' | 'mp4' | 'wav' | 'mpeg' | 'flac' | 'noise', size: number = 4096): Uint8Array => {
  const bytes = new Uint8Array(size).fill(0x11)
  const head: Record<string, number[]> = {
    webm: [0x1a, 0x45, 0xdf, 0xa3],
    ogg: [...'OggS'].map(char => char.charCodeAt(0)),
    mp4: [0, 0, 0, 0x20, ...'ftypM4A '].map(item => typeof item === 'string' ? item.charCodeAt(0) : item),
    wav: [...'RIFF\u0000\u0000\u0000\u0000WAVE'].map(char => char.charCodeAt(0)),
    mpeg: [...'ID3'].map(char => char.charCodeAt(0)),
    flac: [...'fLaC'].map(char => char.charCodeAt(0)),
    noise: [0x00, 0x01, 0x02, 0x03],
  }
  bytes.set(head[container], 0)

  return bytes
}

/**
 * A real server context with `server-api`, a voice host holding `providers`, and the voice tree's
 * handlers — called over a socket with `fetch`, the way a browser sends a recording.
 */
export const makeVoiceHarness = async (label: string, opts: VoiceHarnessOptions = {}): Promise<VoiceHarness> => {
  const service = `server-voice-${label}`
  const context = makeServerContext(config<ServerConfig>(service, {
    services: { [service]: { service, type: AppType.Backend, host: '127.0.0.1', default: true } },
  } as Partial<ServerConfig>)) as ServerContext<ServerConfig>
  const served = appendApiServer(context)
  const voice = opts.noHost === true ? null : appendVoiceService(context)
  for (const provider of opts.providers ?? []) {
    voice?.register(provider)
  }
  const tree = makeVoiceProtocols({ alias: `voice-${label}`, path: '/voice', ...(opts.maxBytes != null ? { maxBytes: opts.maxBytes } : {}) })
  context.registerEntrypoints(voiceHandlersOf(tree, opts.hooks ?? {}).serve())
  context.configure()
  await context.init()
  const server = served.getApiServer().server
  await server.listen({ port: 0, host: '127.0.0.1' })
  const base = `http://127.0.0.1:${(server.server.address() as AddressInfo).port}`

  const post: VoiceHarness['post'] = async (bytes, type, query = {}) => {
    const search = new URLSearchParams(Object.entries(query).map(([key, value]): [string, string] => [key, `${value}`]))
    const suffix = search.size > 0 ? `?${search.toString()}` : ''

    return await fetch(`${base}/voice/transcribe${suffix}`, { method: 'POST', body: bytes, headers: { 'content-type': type } })
  }

  const options: VoiceHarness['options'] = async () => await fetch(`${base}/voice`)

  return { base, tree, voice, post, options, close: async () => { await server.close() } }
}
