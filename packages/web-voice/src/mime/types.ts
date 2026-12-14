/** Which type the browser's recorder records in. */
export interface VoiceMimeHelper {
  /**
   * The first of `types` (default `VOICE_RECORDER_TYPES`) that `isTypeSupported` accepts (default
   * `MediaRecorder.isTypeSupported`); `''` — the browser's own default — when none is; `null` when
   * there is no `MediaRecorder` to ask.
   */
  pick: (isTypeSupported?: (type: string) => boolean, types?: readonly string[]) => string | null
}
