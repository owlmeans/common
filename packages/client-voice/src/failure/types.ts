import type { VoiceFailure } from '../types.js'

/** What went wrong with a dictation, in the vocabulary a UI phrases. */
export interface VoiceFailureHelper {
  /**
   * The failure an error means: an HTTP status first (400 empty, 402/428 refused, 413 too long, 415
   * unsupported, 503 unavailable, any other failed), then a device error's name (`NotAllowedError` /
   * `SecurityError` denied, `NotFoundError` / `OverconstrainedError` no microphone, `NotReadableError` /
   * `AbortError` busy, `NotSupportedError` unsupported), else failed. A `VoiceFailure` is answered as it is.
   */
  of: (error: unknown) => VoiceFailure
}
