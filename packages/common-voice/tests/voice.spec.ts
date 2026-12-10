import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { ResilientError } from '@owlmeans/error'
import { openProtocol } from '@owlmeans/entrypoint'
import { route, RouteMethod, RouteProtocols, streamBodyOf } from '@owlmeans/route'
import {
  DEFAULT_VOICE_ALIAS, makeVoiceProtocols, VOICE_AUDIO_TYPES, VOICE_LIMITS, VOICE_LIVE_MAX_FRAME_BYTES, VoiceEmptyError,
  VoiceLiveAudioSchema, VoiceLiveDoneSchema, VoiceLiveError, VoiceLiveFailureSchema, VoiceLiveReadySchema,
  VoiceLiveStartSchema, VoiceOptionsSchema, VoiceProviderError, VoiceTooLongError, VoiceTranscribeQuerySchema,
  VoiceTranscriptSchema, voiceTypeHelper, VoiceUnavailableError, VoiceUnsupportedTypeError,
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

  test('live is a socket route under the base, or at <path>/live under a socket base it inherits', () => {
    const tree = makeVoiceProtocols({ path: '/voice', guards: 'g' })
    expect(tree.live.alias).toBe('voice:live')
    expect(tree.live.route.route).toMatchObject({ path: '/live', parent: DEFAULT_VOICE_ALIAS, protocol: RouteProtocols.SOCKET })

    const socketBase = openProtocol(route('app:update', '/update'))
    const moved = makeVoiceProtocols({ alias: 'app:voice', path: '/voice', guards: 'g', socketBase })
    expect(moved.live.alias).toBe('app:voice:live')
    expect(moved.live.route.route).toMatchObject({ path: '/voice/live', parent: 'app:update', protocol: RouteProtocols.SOCKET })
    expect(moved.transcribe.route.route.parent).toBe('app:voice')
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
    expect(ajv.compile(VoiceOptionsSchema)({ enabled: true, maxSeconds: 300, maxBytes: 1024, types: [], live: true })).toBe(true)
  })

  test('the live frames validate their wire shapes; audio is canonical base64 up to one frame', () => {
    const strict = new Ajv()
    const audio = strict.compile(VoiceLiveAudioSchema)
    expect(strict.compile(VoiceLiveStartSchema)({ language: 'en', scope: 'p1' })).toBe(true)
    expect(strict.compile(VoiceLiveStartSchema)({ language: 'not a tag' })).toBe(false)
    expect(strict.compile(VoiceLiveStartSchema)({ seconds: 3 })).toBe(false)
    expect(audio({ audio: Buffer.alloc(4800).toString('base64') })).toBe(true)
    expect(audio({ audio: Buffer.alloc(VOICE_LIVE_MAX_FRAME_BYTES).toString('base64') })).toBe(true)
    expect(audio({ audio: Buffer.alloc(VOICE_LIVE_MAX_FRAME_BYTES + 3).toString('base64') })).toBe(false)
    expect(audio({ audio: 'not base64!' })).toBe(false)
    expect(strict.compile(VoiceLiveReadySchema)({ maxSeconds: 300 })).toBe(true)
    expect(strict.compile(VoiceLiveDoneSchema)({ text: 'hi', seconds: 2 })).toBe(true)
    expect(strict.compile(VoiceLiveFailureSchema)({ status: 402, code: 'out-of-tokens:voice-budget' })).toBe(true)
    expect(strict.compile(VoiceLiveFailureSchema)({ status: 200, code: 'x' })).toBe(false)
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

  test('a live failure keeps the frame\'s code as its message and the status as its response status', () => {
    const error = VoiceLiveError.fromFailure({ status: 402, code: 'out-of-tokens:voice-budget' })

    expect(error).toBeInstanceOf(VoiceLiveError)
    expect(error.message).toBe('out-of-tokens:voice-budget')
    expect(error.responseStatus).toBe(402)
    expect(new VoiceLiveError().message).toBe('voice:live:failed')
    expect(ResilientError.ensure(ResilientError.marshal(error))).toBeInstanceOf(VoiceLiveError)
  })
})
