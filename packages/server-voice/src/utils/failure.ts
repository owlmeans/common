import { VOICE_LIVE_CODE_MAX_LENGTH, VoiceError } from '@owlmeans/common-voice'
import { isResilientError, ResilientError } from '@owlmeans/error'
import { httpErrorHelper } from '@owlmeans/server-api/utils'
import { VOICE_LIVE_SERVER_FAULT } from './failure/consts.js'
import type { VoiceLiveFailureUtils } from './failure/types.js'

export const createVoiceLiveFailureUtils = (): VoiceLiveFailureUtils => {
  const isFault: VoiceLiveFailureUtils['isFault'] = error =>
    httpErrorHelper.errorStatus(error) >= 500 && !(error instanceof VoiceError)

  const of: VoiceLiveFailureUtils['of'] = error => {
    const status = httpErrorHelper.errorStatus(error)
    const refusal = status < 500 && isResilientError(error) && error.type !== ResilientError.typeName
    const message = error instanceof Error ? error.message : ''
    const code = (refusal || error instanceof VoiceError) && message !== ''
      ? message.slice(0, VOICE_LIVE_CODE_MAX_LENGTH)
      : VOICE_LIVE_SERVER_FAULT

    return { status, code }
  }

  return { of, isFault }
}

export const voiceLiveFailureUtils = createVoiceLiveFailureUtils()
