import type { VoiceLiveStart } from '@owlmeans/common-voice'

/** The inbound frames of a live session, checked against their schemas. */
export interface VoiceLiveFrameUtils {
  /** The `start` hints, or `null` when the payload is not a `VoiceLiveStart`. */
  start: (payload: unknown) => VoiceLiveStart | null
  /**
   * The PCM bytes of an `audio` frame (a copy the provider may keep), or `null` when the payload is
   * not canonical base64 of an even, non-zero byte count up to `VOICE_LIVE_MAX_FRAME_BYTES`.
   */
  audio: (payload: unknown) => Uint8Array | null
}
