import { VoiceProviderError } from '@owlmeans/common-voice'
import { STATIC_VOICE_PROVIDER } from './consts.js'
import type {
  StaticVoiceCall, StaticVoiceLiveCall, StaticVoiceLiveProvider, StaticVoiceLiveProviderOptions, StaticVoiceProvider,
  StaticVoiceProviderOptions, VoiceLiveSession,
} from './types.js'

/**
 * A provider that answers the same text to every recording and keeps each call — for tests and local
 * development. With `seconds` it reports a duration usage, without one it reports nothing (the host's
 * own measure is billed).
 */
export const makeStaticVoiceProvider = (options: StaticVoiceProviderOptions): StaticVoiceProvider => {
  const id = options.id ?? STATIC_VOICE_PROVIDER
  const model = options.model ?? STATIC_VOICE_PROVIDER
  const calls: StaticVoiceCall[] = []

  const transcribe: StaticVoiceProvider['transcribe'] = async (audio, provided) => {
    calls.push({ audio, options: provided })

    return {
      text: options.text,
      model: provided.model ?? model,
      ...(options.language != null ? { language: options.language } : {}),
      usage: options.seconds != null ? { seconds: options.seconds } : {},
    }
  }

  return { id, calls, transcribe, ready: () => true, verify: async () => true }
}

/**
 * A live provider that sends one of `deltas` per appended frame and finishes with `text`, keeping
 * every session — for tests and local development. `fail` makes it fail at `open`, while audio flows
 * (`stream`, through `onFailure`) or at `finish`.
 */
export const makeStaticVoiceLiveProvider = (options: StaticVoiceLiveProviderOptions): StaticVoiceLiveProvider => {
  const id = options.id ?? STATIC_VOICE_PROVIDER
  const sessions: StaticVoiceLiveCall[] = []

  const open: StaticVoiceLiveProvider['open'] = async provided => {
    if (options.fail === 'open') {
      throw new Error('static live provider refused to open')
    }
    const call: StaticVoiceLiveCall = { options: provided, bytes: 0, frames: 0, finished: false, cancelled: false }
    sessions.push(call)
    const model = provided.model ?? options.model ?? STATIC_VOICE_PROVIDER
    const deltas = [...options.deltas ?? []]
    const deltaListeners: Array<(text: string) => void> = []
    const failureListeners: Array<(error: Error) => void> = []

    const append: VoiceLiveSession['append'] = pcm => {
      if (call.finished || call.cancelled) {
        return
      }
      call.bytes += pcm.byteLength
      call.frames += 1
      if (options.fail === 'stream' && call.frames === 1) {
        const failure = new VoiceProviderError(id)
        failureListeners.forEach(listener => listener(failure))
        return
      }
      const delta = deltas.shift()
      if (delta != null) {
        deltaListeners.forEach(listener => listener(delta))
      }
    }

    const finish: VoiceLiveSession['finish'] = async () => {
      call.finished = true
      if (options.fail === 'finish') {
        throw new Error('static live provider failed to finish')
      }

      return {
        text: call.bytes > 0 ? options.text : '',
        model,
        ...(options.language != null ? { language: options.language } : {}),
        usage: options.seconds != null && call.bytes > 0 ? { seconds: options.seconds } : {},
      }
    }

    const session: VoiceLiveSession = {
      model,
      append,
      onDelta: listener => { deltaListeners.push(listener) },
      onFailure: listener => { failureListeners.push(listener) },
      finish,
      cancel: () => { call.cancelled = true },
    }

    return session
  }

  return { id, sessions, open, ready: () => true }
}
