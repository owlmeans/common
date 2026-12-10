/** Where recognized text goes into a value. */
export interface VoiceTextMergeOptions {
  /** The selection's start; absent = the end of the value (append). */
  start?: number
  /** The selection's end; absent = `start`. */
  end?: number
  /** The value's ceiling: a longer insertion is cut. */
  maxLength?: number
}

/** A value with recognized text in it. */
export interface VoiceTextMerge {
  value: string
  /** Where the caret goes: right after the inserted text. */
  caret: number
  /** The insertion was cut to fit `maxLength`. */
  truncated: boolean
}

/** Recognized text into an input's value. */
export interface VoiceTextHelper {
  /**
   * Replace the selection (default: append at the end) with `text`, trimmed, with one separating
   * space on a side that needs it, cut to `maxLength`.
   */
  merge: (value: string, text: string, options?: VoiceTextMergeOptions) => VoiceTextMerge
}
