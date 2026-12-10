import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { ResilientError } from '@owlmeans/error'
import { RouteMethod, streamBodyOf } from '@owlmeans/route'
import {
  DEFAULT_VOICE_ALIAS, makeVoiceProtocols, VOICE_AUDIO_TYPES, VOICE_LIMITS, VoiceEmptyError, VoiceOptionsSchema,
  VoiceProviderError, VoiceTooLongError, VoiceTranscribeQuerySchema, VoiceTranscriptSchema, voiceTypeHelper,
  VoiceUnavailableError, VoiceUnsupportedTypeError,
} from '../src/index.js'

describe('@owlmeans/common-voice — makeVoiceProtocols', () => {
  test('declares options (GET /) and a streamed transcribe (POST /transcribe) under one base', () => {
    const tree = makeVoiceProtocols({ path: '/voice', guards: 'g' })

    expect(tree.base.alias).toBe(DEFAULT_VOICE_ALIAS)
    expect(tree.base.guards).toEqual(['g'])
    expect([tree.options, tree.transcribe].map(item => [item.alias, item.route.route.path, item.route.route.method])).toEqual([
      ['voice:options', '/', RouteMethod.GET],
      ['voice:transcribe', '/transcribe', RouteMethod.POST],
    ])
    expect(streamBodyOf(tree.transcribe.route.route)).toEqual({ maxBytes: VOICE_LIMITS.maxBytes, types: [...VOICE_AUDIO_TYPES] })
    expect(streamBodyOf(tree.options.route.route)).toBeNull()
  })

  test('a tree under a parent inherits it; the ceiling and the types are configurable', () => {
    const parent = makeVoiceProtocols({ alias: 'p', path: '/p' }).base
    const tree = makeVoiceProtocols({
      alias: 'app:voice', parent, path: '/voice', service: 'manager-api', maxBytes: 1024, types: ['audio/webm'],
    })

    expect(tree.base.route.route).toMatchObject({ parent: 'p', service: 'manager-api' })
    expect(tree.transcribe.alias).toBe('app:voice:transcribe')
    expect(tree.transcribe.route.route.service).toBe('manager-api')
    expect(streamBodyOf(tree.transcribe.route.route)).toEqual({ maxBytes: 1024, types: ['audio/webm'] })
  })
})

describe('@owlmeans/common-voice — schemas', () => {
  const ajv = new Ajv({ coerceTypes: true })

  test('the query takes coerced seconds, a language tag and a scope — and nothing else', () => {
    const validate = ajv.compile(VoiceTranscribeQuerySchema)
    const query: Record<string, unknown> = { seconds: '12.5', language: 'pt-BR', scope: 'project-1' }

    expect(validate(query)).toBe(true)
    expect(query.seconds).toBe(12.5)
    expect(validate({})).toBe(true)
    expect(validate({ seconds: -1 })).toBe(false)
    expect(validate({ language: 'not a tag' })).toBe(false)
    expect(validate({ other: 'x' })).toBe(false)
  })

  test('the transcript and the options validate their wire shapes', () => {
    expect(ajv.compile(VoiceTranscriptSchema)({ text: 'hello', seconds: 3, language: 'en' })).toBe(true)
    expect(ajv.compile(VoiceTranscriptSchema)({ text: 'hello' })).toBe(false)
    expect(ajv.compile(VoiceOptionsSchema)({ enabled: true, maxSeconds: 300, maxBytes: 1024, types: ['audio/webm'] })).toBe(true)
  })
})

describe('@owlmeans/common-voice — voiceTypeHelper', () => {
  test('baseOf strips parameters and lower-cases; extensionOf and filenameOf name the file', () => {
    expect(voiceTypeHelper.baseOf('Audio/WebM; codecs=opus')).toBe('audio/webm')
    expect([
      'audio/webm;codecs=opus', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/flac',
    ].map(voiceTypeHelper.extensionOf)).toEqual(['webm', 'ogg', 'mp4', 'm4a', 'mp3', 'wav', 'wav', 'flac'])
    expect(voiceTypeHelper.filenameOf('audio/ogg;codecs=opus')).toBe('voice.ogg')
    expect(voiceTypeHelper.extensionOf('video/webm')).toBe('')
    expect(voiceTypeHelper.filenameOf('application/octet-stream')).toBe('voice')
  })

  test('isAccepted compares bases against the accepted list or the one given', () => {
    expect(voiceTypeHelper.isAccepted('audio/webm;codecs=opus')).toBe(true)
    expect(voiceTypeHelper.isAccepted('audio/wave')).toBe(true)
    expect(voiceTypeHelper.isAccepted('video/mp4')).toBe(false)
    expect(voiceTypeHelper.isAccepted('')).toBe(false)
    expect(voiceTypeHelper.isAccepted('audio/ogg', ['audio/webm'])).toBe(false)
  })
})

describe('@owlmeans/common-voice — errors', () => {
  test('each refusal declares its status; the 5xx ones opt in; all survive marshalling', () => {
    expect([VoiceEmptyError, VoiceTooLongError, VoiceUnsupportedTypeError, VoiceProviderError, VoiceUnavailableError]
      .map(item => item.httpStatus)).toEqual([400, 413, 415, 502, 503])
    expect(VoiceProviderError.allowServerErrorStatus).toBe(true)
    expect(VoiceUnavailableError.allowServerErrorStatus).toBe(true)

    const rebuilt = ResilientError.ensure(ResilientError.marshal(new VoiceTooLongError('320')))
    expect(rebuilt).toBeInstanceOf(VoiceTooLongError)
    expect(rebuilt.message).toContain('voice:too-long:320')
  })
})
