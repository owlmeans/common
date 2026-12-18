import { ANSI_SEQUENCE } from './text/consts.js'
import type { TextUtils } from './text/types.js'

export const createTextUtils = (): TextUtils => {
  const utf8Width: TextUtils['utf8Width'] = codePoint =>
    codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4

  const stripAnsi: TextUtils['stripAnsi'] = text => text.replace(ANSI_SEQUENCE, '')

  return { utf8Width, stripAnsi }
}

export const textUtils = createTextUtils()
