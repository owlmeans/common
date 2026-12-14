import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { VOICE_AUDIO_TYPES, VoiceEmptyError, VoiceProviderError, VoiceTooLongError } from '@owlmeans/common-voice'
import { ApiStatusError } from '@owlmeans/api'
import { voiceFailureHelper, VoiceFailureKind } from '../src/index.js'
import { makeVoiceClientHarness, recordingOf } from './context.js'
import type { VoiceClientHarness } from './context.js'

describe('@owlmeans/client-voice — makeVoiceClient against a real voice service', () => {
  let harness: VoiceClientHarness

  beforeAll(async () => { harness = await makeVoiceClientHarness('calls') })
  afterAll(async () => { await harness.close() })

  test('options reads whether dictation is on and its ceilings', async () => {
    expect(await harness.voice.options()).toEqual({
      enabled: true, maxSeconds: 10, maxBytes: 10 * 1024 * 1024, types: [...VOICE_AUDIO_TYPES],
    })
  })

  test('transcribe sends the recording under its base type with the measured seconds and the scope', async () => {
    const answer = await harness.voice.transcribe(recordingOf(32_000, 3.456), { scope: 'project-7', language: 'en' })

    expect(answer).toEqual({ text: 'Hello there', seconds: 3.46, language: 'en' })
    expect(harness.provider.calls.at(-1)?.audio).toMatchObject({ type: 'audio/webm', filename: 'voice.webm', seconds: 3.46 })
    expect(harness.provider.calls.at(-1)?.options.language).toBe('en')
    expect(harness.settled.at(-1)).toMatchObject({ seconds: 3.46, bytes: 32_000, type: 'audio/webm' })
  })

  test('a recording past the service\'s duration is refused with a status the failure helper reads', async () => {
    let failure: unknown
    try {
      await harness.voice.transcribe(recordingOf(4_000, 30))
    } catch (error) {
      failure = error
    }

    expect(voiceFailureHelper.of(failure)).toMatchObject({ kind: VoiceFailureKind.TooLong, status: 413 })
  })
})

describe('@owlmeans/client-voice — voiceFailureHelper', () => {
  test('device errors by name', () => {
    const named = (name: string) => Object.assign(new Error(name), { name })

    expect(['NotAllowedError', 'SecurityError', 'NotFoundError', 'OverconstrainedError', 'NotReadableError', 'AbortError', 'NotSupportedError']
      .map(name => voiceFailureHelper.of(named(name)).kind)).toEqual([
      VoiceFailureKind.Denied, VoiceFailureKind.Denied, VoiceFailureKind.NoMicrophone, VoiceFailureKind.NoMicrophone,
      VoiceFailureKind.Busy, VoiceFailureKind.Busy, VoiceFailureKind.Unsupported,
    ])
  })

  test('HTTP statuses, voice errors and anything else', () => {
    const status = (code: number) => new ApiStatusError(code)

    expect([400, 402, 428, 413, 415, 503, 500].map(code => voiceFailureHelper.of(status(code)).kind)).toEqual([
      VoiceFailureKind.Empty, VoiceFailureKind.Refused, VoiceFailureKind.Refused, VoiceFailureKind.TooLong,
      VoiceFailureKind.Unsupported, VoiceFailureKind.Unavailable, VoiceFailureKind.Failed,
    ])
    expect(voiceFailureHelper.of(new VoiceEmptyError())).toMatchObject({ kind: VoiceFailureKind.Empty, status: 400 })
    expect(voiceFailureHelper.of(new VoiceTooLongError())).toMatchObject({ kind: VoiceFailureKind.TooLong, status: 413 })
    expect(voiceFailureHelper.of(new VoiceProviderError())).toMatchObject({ kind: VoiceFailureKind.Failed, status: 502 })
    expect(voiceFailureHelper.of(new Error('offline')).kind).toBe(VoiceFailureKind.Failed)

    const known = { kind: VoiceFailureKind.Busy, error: null }
    expect(voiceFailureHelper.of(known)).toBe(known)
  })
})
