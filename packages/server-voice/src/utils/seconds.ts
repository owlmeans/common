import { VOICE_MAX_BITRATE, VOICE_SECONDS_TOLERANCE } from '@owlmeans/common-voice'
import type { VoiceSecondsUtils } from './seconds/types.js'

export const createVoiceSecondsUtils = (): VoiceSecondsUtils => {
  const floorOf: VoiceSecondsUtils['floorOf'] = bytes => bytes * 8 / VOICE_MAX_BITRATE

  const exceeds: VoiceSecondsUtils['exceeds'] = (claimed, floor, maxSeconds) => {
    const ceiling = maxSeconds + VOICE_SECONDS_TOLERANCE

    return (claimed ?? 0) > ceiling || floor > ceiling
  }

  const billedOf: VoiceSecondsUtils['billedOf'] = (usage, claimed, floor, maxSeconds) => {
    const reported = usage.seconds
    if (typeof reported === 'number' && Number.isFinite(reported) && reported > 0) {
      return reported
    }

    return Math.min(maxSeconds, Math.max(1, claimed ?? 0, floor))
  }

  return { floorOf, exceeds, billedOf }
}

export const voiceSecondsUtils = createVoiceSecondsUtils()
