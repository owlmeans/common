import type { VoiceLiveFailure } from '@owlmeans/common-voice'

/** A second `start` while a session runs on the same socket. */
export const VOICE_LIVE_BUSY: Readonly<VoiceLiveFailure> = Object.freeze({ status: 409, code: 'voice:busy:session' })

/** A `start` whose hints do not pass `VoiceLiveStartSchema`. */
export const VOICE_LIVE_MALFORMED_START: Readonly<VoiceLiveFailure> = Object.freeze({ status: 400, code: 'voice:malformed:start' })
