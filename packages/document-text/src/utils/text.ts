import {
  ATX_HEADING, CENTRAL_EUROPEAN_BYTES, CENTRAL_EUROPEAN_ENCODING, CYRILLIC_ENCODING, CYRILLIC_SHARE, FALLBACK_ENCODING,
  GUESS_SAMPLE_BYTES, HEADING_MAX_CHARS,
} from './text/consts.local.js'
import type { TextUtils } from './text/types.js'

export const createTextUtils = (): TextUtils => {
  const isAsciiLetter = (byte: number | undefined): boolean =>
    byte != null && ((byte >= 0x41 && byte <= 0x5a) || (byte >= 0x61 && byte <= 0x7a))

  const normalize = (text: string): string => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')

  const decodeAs: TextUtils['decodeAs'] = (bytes, encoding) => {
    try {
      return new TextDecoder(encoding).decode(bytes)
    } catch {
      return new TextDecoder(FALLBACK_ENCODING).decode(bytes)
    }
  }

  /** The byte order mark's encoding, else UTF-16 told by a zero in every other byte of the head. */
  const markedEncoding = (bytes: Uint8Array): string | undefined => {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le'
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be'
    const head = bytes.subarray(0, 256)
    if (head.length < 8) return undefined
    let even = 0
    let odd = 0
    head.forEach((byte, at) => {
      if (byte !== 0) return
      if (at % 2 === 0) even++
      else odd++
    })
    const half = head.length / 2
    if (odd > half * 0.7 && even < half * 0.1) return 'utf-16le'

    return even > half * 0.7 && odd < half * 0.1 ? 'utf-16be' : undefined
  }

  const guess = (bytes: Uint8Array): string => {
    const sample = bytes.subarray(0, GUESS_SAMPLE_BYTES)
    let upper = 0
    let paired = 0
    let central = 0
    sample.forEach((byte, at) => {
      if (byte >= 0xc0) {
        upper++
        if ((sample[at - 1] ?? 0) >= 0xc0) paired++
      }
      if (CENTRAL_EUROPEAN_BYTES.has(byte) && (isAsciiLetter(sample[at - 1]) || isAsciiLetter(sample[at + 1]))) central++
    })
    if (upper > 0 && paired / upper >= CYRILLIC_SHARE) return CYRILLIC_ENCODING

    return central > 0 ? CENTRAL_EUROPEAN_ENCODING : FALLBACK_ENCODING
  }

  const decode: TextUtils['decode'] = (bytes, declared) => {
    const marked = markedEncoding(bytes)
    if (marked != null) return { text: normalize(decodeAs(bytes, marked)) }
    try {
      return { text: normalize(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
    } catch {
      if (declared != null && !/^utf-?8$/i.test(declared)) return { text: normalize(decodeAs(bytes, declared)) }
      const guessed = guess(bytes)

      return { text: normalize(decodeAs(bytes, guessed)), guessed }
    }
  }

  const cut: TextUtils['cut'] = (text, max) => {
    if (text.length <= max) return { text, left: 0 }
    const head = text.slice(0, max)
    const at = Math.max(head.lastIndexOf('\n'), head.lastIndexOf(' '))
    const kept = (at > max * 0.6 ? head.slice(0, at) : head).trimEnd()

    return { text: kept, left: text.length - kept.length }
  }

  const line: TextUtils['line'] = (text, max) => {
    const flat = text.replace(/\s+/g, ' ').trim()

    return flat.length <= max ? flat : `${cut(flat, max - 1).text}…`
  }

  const heading: TextUtils['heading'] = markdown =>
    ATX_HEADING.exec(markdown)?.[1]?.slice(0, HEADING_MAX_CHARS).replace(/[ \t#]+$/, '')

  const letters: TextUtils['letters'] = text => (text.match(/[\p{L}\p{N}]/gu) ?? []).length

  return { decode, decodeAs, cut, line, heading, letters }
}

export const textUtils = createTextUtils()
