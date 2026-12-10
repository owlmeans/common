import { apiStatusHelper } from '@owlmeans/api/status'
import { VOICE_DEVICE_FAILURES, VOICE_STATUS_FAILURES, VoiceFailureKind } from './consts.js'
import type { VoiceFailureHelper } from './failure/types.js'
import type { VoiceFailure } from './types.js'

export const createVoiceFailureHelper = (): VoiceFailureHelper => {
  const kinds: readonly string[] = Object.values(VoiceFailureKind)

  const isFailure = (value: unknown): value is VoiceFailure =>
    typeof value === 'object' && value != null && 'error' in value
    && kinds.includes((value as { kind?: unknown }).kind as string)

  const of: VoiceFailureHelper['of'] = error => {
    if (isFailure(error)) {
      return error
    }
    const status = apiStatusHelper.httpStatusOf(error)
    if (status != null) {
      return { kind: VOICE_STATUS_FAILURES[status] ?? VoiceFailureKind.Failed, status, error }
    }
    const name = typeof error === 'object' && error != null ? (error as { name?: unknown }).name : undefined
    const device = typeof name === 'string' ? VOICE_DEVICE_FAILURES[name] : undefined

    return { kind: device ?? VoiceFailureKind.Failed, error }
  }

  return { of }
}

export const voiceFailureHelper = createVoiceFailureHelper()
