import { ANSI_SEQUENCE } from './text/consts.js'
import type { TextUtils } from './text/types.js'

export const createTextUtils = (): TextUtils => {
  const utf8Width: TextUtils['utf8Width'] = codePoint =>
    codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4

  const stripAnsi: TextUtils['stripAnsi'] = text => text.replace(ANSI_SEQUENCE, '')

  const clip: TextUtils['clip'] = (text, max) => {
    if (text.length <= max) return text
    if (max < 1) return ''
    const last = text.charCodeAt(max - 2)
    // A high surrogate standing last would lose its other half.
    const end = last >= 0xd800 && last <= 0xdbff ? max - 2 : max - 1

    return `${text.slice(0, end).trimEnd()}…`
  }

  return { utf8Width, stripAnsi, clip }
}

export const textUtils = createTextUtils()
