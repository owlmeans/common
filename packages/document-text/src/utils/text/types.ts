/** Bytes read as characters. */
export interface DecodedText {
  /** The text, a leading byte order mark dropped, line ends normalised to `\n`. */
  text: string
  /** The encoding the letters fit, when neither the bytes nor a declaration name one. */
  guessed?: string
}

/** A text kept within a limit. */
export interface CutText {
  text: string
  /** How many characters were left out. */
  left: number
}

/** Text primitives every reader shares. */
export interface TextUtils {
  /** A byte order mark decides, then UTF-8 when the bytes are valid UTF-8, then `declared`, then the letters. */
  decode: (bytes: Uint8Array, declared?: string) => DecodedText
  /** Bytes in a named encoding; an unknown name reads as Windows-1252. */
  decodeAs: (bytes: Uint8Array, encoding: string) => string
  /** At most `max` characters, cut at a line or a word. */
  cut: (text: string, max: number) => CutText
  /** One line of at most `max` characters — whitespace collapsed, cut at a word. */
  line: (text: string, max: number) => string
  /** The first heading of a Markdown text. */
  heading: (markdown: string) => string | undefined
  /** How many letters and digits a text holds. */
  letters: (text: string) => number
}
