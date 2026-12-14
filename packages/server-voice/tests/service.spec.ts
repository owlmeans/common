import { describe, expect, test } from 'bun:test'
import { VoiceUnavailableError } from '@owlmeans/common-voice'
import { AppType, makeBasicContext } from '@owlmeans/context'
import type { BasicConfig } from '@owlmeans/context'
import { appendVoiceService, makeStaticVoiceProvider, VOICE_SERVICE, voiceServiceOf } from '../src/index.js'
import type { VoiceAudio, VoiceProvider } from '../src/index.js'

const context = () => makeBasicContext({ ready: false, service: 'voice-host', type: AppType.Backend, services: {} } as BasicConfig)

const audio: VoiceAudio = { bytes: new Uint8Array(8), type: 'audio/webm', filename: 'voice.webm' }

describe('@owlmeans/server-voice — the voice host', () => {
  test('appendVoiceService is idempotent and reachable before init; the last registered provider is active', () => {
    const ctx = context()
    const host = appendVoiceService(ctx)
    const first = makeStaticVoiceProvider({ id: 'first', text: 'one' })
    const second = makeStaticVoiceProvider({ id: 'second', text: 'two' })
    host.register(first)
    host.register(second)

    expect(appendVoiceService(ctx)).toBe(host)
    expect(voiceServiceOf(ctx)).toBe(host)
    expect(host.alias).toBe(VOICE_SERVICE)
    expect(host.active()).toBe(second)
    expect(host.get('first')).toBe(first)
    expect(host.get('missing')).toBeNull()
    expect(host.list().map(provider => provider.id)).toEqual(['first', 'second'])
  })

  test('transcribe goes to the named or the active provider; none, or an unconfigured one, is unavailable', async () => {
    const ctx = context()
    const host = appendVoiceService(ctx)
    await expect(host.transcribe(audio)).rejects.toBeInstanceOf(VoiceUnavailableError)
    expect(host.available()).toBe(false)

    const named = makeStaticVoiceProvider({ id: 'named', text: 'named', seconds: 2 })
    const keyless: VoiceProvider = { id: 'keyless', ready: () => false, transcribe: async () => ({ text: '', model: 'x', usage: {} }) }
    host.register(named)
    host.register(keyless)

    expect(host.available()).toBe(false)
    expect(host.available('named')).toBe(true)
    await expect(host.transcribe(audio)).rejects.toBeInstanceOf(VoiceUnavailableError)
    expect(await host.transcribe(audio, { provider: 'named', model: 'm2' })).toEqual({ text: 'named', model: 'm2', usage: { seconds: 2 } })
    expect(named.calls[0].options).toEqual({ model: 'm2' })
  })

  test('the host runs every provider\'s init while the context initializes; a context without a host has none', async () => {
    const ctx = context()
    const started: string[] = []
    appendVoiceService(ctx).register({ id: 'p', init: async () => { started.push('p') }, transcribe: async () => ({ text: '', model: 'p', usage: {} }) })
    ctx.configure()
    await ctx.init()

    expect(started).toEqual(['p'])
    expect(() => voiceServiceOf(context())).toThrow(VoiceUnavailableError)
  })
})
