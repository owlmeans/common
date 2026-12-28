import { markdownUtils } from '../utils/markdown.js'
import { textUtils } from '../utils/text.js'
import {
  RTF_CHARSETS, RTF_CODE_PAGES, RTF_CONTROL_SYMBOLS, RTF_CONTROL_WORD, RTF_DEFAULT_ENCODING, RTF_SKIPPED, RTF_SYMBOLS,
} from './rtf/consts.local.js'
import type { RtfState } from './rtf/types.local.js'
import { titleHelper } from './title.js'
import type { DocumentReader } from './types.js'

/** RTF to Markdown: the control words walked once, headings by outline level, tables by their cells. */
export const createRtfReader = (): DocumentReader => {
  const blocksOf = (source: string): string[] => {
    const blocks: string[] = []
    const groups: RtfState[] = []
    const fontEncodings = new Map<number, string>()
    let state: RtfState = { skip: false, fonts: false, font: null, standIn: 1, hidden: false }
    let encoding = RTF_DEFAULT_ENCODING
    let text = ''
    let bytes: number[] = []
    let rows: string[][] = []
    let row: string[] = []
    let inTable = false
    let outline: number | null = null
    let bullet = false
    let skipChars = 0

    /** Bytes are decoded together: a character of some encodings takes two. */
    const flushBytes = (): void => {
      if (bytes.length === 0) return
      const named = state.font != null ? fontEncodings.get(state.font) : undefined
      text += textUtils.decodeAs(Uint8Array.from(bytes), named ?? encoding)
      bytes = []
    }

    const put = (value: string): void => {
      flushBytes()
      if (!state.skip && !state.hidden) text += value
    }

    const putByte = (byte: number): void => {
      if (skipChars > 0) skipChars--
      else if (!state.skip && !state.hidden) bytes.push(byte)
    }

    const take = (): string => {
      flushBytes()
      const taken = text.trim()
      text = ''
      return taken
    }

    const closeTable = (): void => {
      if (row.length > 0) rows.push(row)
      if (rows.length > 0) blocks.push(markdownUtils.table(rows))
      rows = []
      row = []
    }

    const closeParagraph = (): void => {
      if (inTable) {
        put(' ')
        return
      }
      const taken = take()
      if (taken === '') return
      closeTable()
      blocks.push(outline != null ? markdownUtils.heading(outline + 1, taken) : bullet ? `- ${taken}` : taken)
      bullet = false
    }

    const onWord = (word: string, value: number | null): void => {
      if (word === 'fonttbl') state = { ...state, fonts: true, skip: true }
      else if (word === 'f' && value != null) {
        flushBytes()
        state.font = value
      } else if (state.fonts) {
        const named = word === 'fcharset' && value != null ? RTF_CHARSETS[value] : undefined
        if (named != null && state.font != null) fontEncodings.set(state.font, named)
      } else if (RTF_SKIPPED.has(word)) state.skip = true
      // A text box keeps its text inside a group old readers skip.
      else if (word === 'shptxt') state.skip = false
      else if (word === 'ansicpg') encoding = RTF_CODE_PAGES[value ?? 0] ?? encoding
      else if (word === 'mac') encoding = 'macintosh'
      else if (word === 'uc') state.standIn = Math.min(Math.max(value ?? 1, 0), 8)
      else if (word === 'u' && value != null) {
        put(String.fromCharCode(value < 0 ? value + 0x10000 : value & 0xffff))
        skipChars = state.standIn
      } else if (word === 'v') {
        flushBytes()
        state.hidden = value !== 0
      } else if (word === 'plain') {
        flushBytes()
        state = { ...state, hidden: false, font: null }
      } else if (state.skip) return
      else if (word === 'par' || word === 'sect' || word === 'page') closeParagraph()
      else if (word === 'pard') {
        outline = null
        inTable = false
      } else if (word === 'outlinelevel') outline = value != null && value >= 0 && value < 9 ? value : null
      else if (word === 'intbl') {
        if (!inTable) closeParagraph()
        inTable = true
      } else if (word === 'cell' || word === 'nestcell') row.push(take().replace(/\s+/g, ' '))
      else if (word === 'row' || word === 'nestrow') {
        if (row.length > 0) rows.push(row)
        row = []
        inTable = false
      } else if (word === 'listtext' || word === 'pntext') {
        // The marker old readers show; the item itself follows the group.
        state.skip = true
        bullet = true
      } else {
        const symbol = RTF_SYMBOLS[word]
        if (symbol != null) put(symbol)
      }
    }

    let at = 0
    while (at < source.length) {
      const char = source[at]!
      if (char === '{') {
        flushBytes()
        groups.push(state)
        state = { ...state }
        skipChars = 0
        at++
      } else if (char === '}') {
        flushBytes()
        state = groups.pop() ?? state
        skipChars = 0
        at++
        if (groups.length === 0) break
      } else if (char === '\r' || char === '\n') at++
      else if (char !== '\\') {
        putByte(char.charCodeAt(0))
        at++
      } else {
        const next = source[at + 1] ?? ''
        if (next === "'") {
          const byte = Number.parseInt(source.slice(at + 2, at + 4), 16)
          if (Number.isFinite(byte)) putByte(byte)
          at += 4
        } else if (next === '*') {
          state.skip = true
          at += 2
        } else if (next === '\r' || next === '\n') {
          closeParagraph()
          at += 2
        } else if (RTF_CONTROL_SYMBOLS[next] != null) {
          if (skipChars > 0) skipChars--
          else put(RTF_CONTROL_SYMBOLS[next])
          at += 2
        } else {
          RTF_CONTROL_WORD.lastIndex = at + 1
          const match = RTF_CONTROL_WORD.exec(source)
          if (match == null) {
            at += 2
            continue
          }
          const value = match[2] != null ? Number(match[2]) : null
          at += 1 + match[0].length
          if (match[1] === 'bin') at += Math.max(0, value ?? 0)
          else onWord(match[1]!, value)
        }
      }
    }
    inTable = false
    closeParagraph()
    closeTable()

    return blocks
  }

  const read: DocumentReader['read'] = async bytes => {
    // One character per byte: RTF is 7-bit, and a byte above it means what the font's encoding says.
    const text = markdownUtils.join(blocksOf(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1')))
    const title = titleHelper.of(undefined, text)

    return { text, ...(title != null ? { title } : {}), warnings: [] }
  }

  return { read }
}

export const rtfReader = createRtfReader()
