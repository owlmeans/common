/** What the readers and writers of stored text share: its UTF-8 width, terminal colours taken out of it, and a cut. */
export interface TextUtils {
  /**
   * The UTF-8 bytes of one code point: 1, 2, 3, or 4 past the Basic Multilingual Plane — a lone surrogate
   * (a code unit `codePointAt` returns as is) counts 3.
   */
  utf8Width: (codePoint: number) => number
  /** `text` without its terminal colour sequences (`ANSI_SEQUENCE`). */
  stripAnsi: (text: string) => string
  /** `text` in at most `max` characters: a longer one is cut and ends with an ellipsis, never inside a surrogate pair. */
  clip: (text: string, max: number) => string
}
