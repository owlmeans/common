import { VoiceLiveAudioSchema, VoiceLiveStartSchema } from '@owlmeans/common-voice'
import type { VoiceLiveAudio } from '@owlmeans/common-voice'
import { Ajv } from 'ajv'
import type { ValidateFunction } from 'ajv'
import type { VoiceLiveFrameUtils } from './frames/types.js'

export const createVoiceLiveFrameUtils = (): VoiceLiveFrameUtils => {
  let compiled: { start: ValidateFunction, audio: ValidateFunction } | null = null
  const validators = (): { start: ValidateFunction, audio: ValidateFunction } => {
    if (compiled == null) {
      const ajv = new Ajv({ strict: false })
      compiled = { start: ajv.compile(VoiceLiveStartSchema), audio: ajv.compile(VoiceLiveAudioSchema) }
    }

    return compiled
  }

  const start: VoiceLiveFrameUtils['start'] = payload => {
    if (!validators().start(payload)) {
      return null
    }
    const { language, scope } = payload as { language?: string, scope?: string }

    return { ...(language != null ? { language } : {}), ...(scope != null ? { scope } : {}) }
  }

  const audio: VoiceLiveFrameUtils['audio'] = payload => {
    if (!validators().audio(payload)) {
      return null
    }
    const bytes = Uint8Array.from(Buffer.from((payload as VoiceLiveAudio).audio, 'base64'))

    return bytes.byteLength > 0 && bytes.byteLength % 2 === 0 ? bytes : null
  }

  return { start, audio }
}

export const voiceLiveFrameUtils = createVoiceLiveFrameUtils()
