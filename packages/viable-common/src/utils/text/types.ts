/** What the test readers share about text: its UTF-8 width, and terminal colours taken out of it. */
export interface TextUtils {
  /**
   * The UTF-8 bytes of one code point: 1, 2, 3, or 4 past the Basic Multilingual Plane — a lone surrogate
   * (a code unit `codePointAt` returns as is) counts 3.
   */
  utf8Width: (codePoint: number) => number
  /** `text` without its terminal colour sequences (`ANSI_SEQUENCE`). */
  stripAnsi: (text: string) => string
}
