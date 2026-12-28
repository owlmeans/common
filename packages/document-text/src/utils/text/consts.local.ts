/** The encoding of a western text that names none. */
export const FALLBACK_ENCODING = 'windows-1252'

/** The encodings a text without a declaration is weighed against. */
export const CYRILLIC_ENCODING = 'windows-1251'
export const CENTRAL_EUROPEAN_ENCODING = 'windows-1250'

/**
 * The share of the upper-half letters that follow another one which makes a text Cyrillic: a western text
 * accents a letter now and then, a Cyrillic one writes whole words there.
 */
export const CYRILLIC_SHARE = 0.4

/**
 * Bytes that are Central European letters in Windows-1250 and signs in Windows-1252 (`ą ł ś ź ż` beside
 * `¹ ³ œ Ÿ ¿`) — next to a letter they are letters.
 */
export const CENTRAL_EUROPEAN_BYTES: ReadonlySet<number> = new Set([
  0x8c, 0x8d, 0x8e, 0x8f, 0x9c, 0x9d, 0x9e, 0x9f, 0xa3, 0xa5, 0xaf, 0xb3, 0xb9, 0xbe, 0xbf,
])

/** The bytes looked at to guess an encoding. */
export const GUESS_SAMPLE_BYTES = 64 * 1024

/** The first ATX heading of a Markdown text. */
export const ATX_HEADING = /^#{1,6}[ \t]+(\S[^\n]*)$/m

/** The longest heading read. */
export const HEADING_MAX_CHARS = 400
