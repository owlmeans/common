import { VOICE_RECORDER_TYPES } from './consts.js'
import type { VoiceMimeHelper } from './mime/types.js'

export const createVoiceMimeHelper = (): VoiceMimeHelper => {
  const native = (): ((type: string) => boolean) | null => {
    if (typeof MediaRecorder === 'undefined') {
      return null
    }

    return typeof MediaRecorder.isTypeSupported === 'function'
      ? type => MediaRecorder.isTypeSupported(type)
      : () => false
  }

  const pick: VoiceMimeHelper['pick'] = (isTypeSupported, types = VOICE_RECORDER_TYPES) => {
    const supported = isTypeSupported ?? native()
    if (supported == null) {
      return null
    }

    return types.find(type => type !== '' && supported(type)) ?? ''
  }

  return { pick }
}

export const voiceMimeHelper = createVoiceMimeHelper()
