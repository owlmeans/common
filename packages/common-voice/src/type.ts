import { VOICE_AUDIO_TYPES, VOICE_FILE_BASENAME, VOICE_TYPE_EXTENSIONS } from './consts.js'
import type { VoiceTypeHelper } from './type/types.js'

export const createVoiceTypeHelper = (): VoiceTypeHelper => {
  const baseOf: VoiceTypeHelper['baseOf'] = type => (type ?? '').split(';')[0].trim().toLowerCase()

  const extensionOf: VoiceTypeHelper['extensionOf'] = type => VOICE_TYPE_EXTENSIONS[baseOf(type)] ?? ''

  const filenameOf: VoiceTypeHelper['filenameOf'] = type => {
    const extension = extensionOf(type)

    return extension !== '' ? `${VOICE_FILE_BASENAME}.${extension}` : VOICE_FILE_BASENAME
  }

  const isAccepted: VoiceTypeHelper['isAccepted'] = (type, types = VOICE_AUDIO_TYPES) => {
    const base = baseOf(type)

    return base !== '' && types.some(accepted => baseOf(accepted) === base)
  }

  return { baseOf, extensionOf, filenameOf, isAccepted }
}

export const voiceTypeHelper = createVoiceTypeHelper()
