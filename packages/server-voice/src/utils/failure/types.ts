import type { VoiceLiveFailure } from '@owlmeans/common-voice'

/** What a live failure frame says about an error. */
export interface VoiceLiveFailureUtils {
  /**
   * The frame of an error: the HTTP status the transcribe route would answer, and the code — the
   * message of a typed refusal (a registered error answering 4xx) or of a voice error, otherwise the
   * generic `voice:failed:server` (an untyped fault is never quoted).
   */
  of: (error: unknown) => VoiceLiveFailure
  /** Whether the error is a fault of the server (5xx, not a voice error) — the operator's to read in the log. */
  isFault: (error: unknown) => boolean
}
