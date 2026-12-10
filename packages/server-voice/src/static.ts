import { STATIC_VOICE_PROVIDER } from './consts.js'
import type { StaticVoiceCall, StaticVoiceProvider, StaticVoiceProviderOptions } from './types.js'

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
