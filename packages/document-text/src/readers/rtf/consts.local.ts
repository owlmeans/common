/** How every RTF file opens. */
export const RTF_SIGNATURE = '{\\rtf'

/** Groups that hold settings or pictures, not the document's text. */
export const RTF_SKIPPED: ReadonlySet<string> = new Set([
  'colortbl', 'stylesheet', 'listtable', 'listoverridetable', 'revtbl', 'rsidtbl', 'generator', 'pict', 'object', 'objdata',
  'themedata', 'colorschememapping', 'datastore', 'latentstyles', 'xmlnstbl', 'fldinst', 'nonshppict', 'filetbl', 'mmathPr',
  'footer', 'footerl', 'footerr', 'footerf', 'bkmkstart', 'bkmkend', 'annotation', 'atnid', 'atnauthor', 'atrfstart',
  'atrfend', 'sp', 'info', 'pgdsctbl', 'userprops', 'wgrffmtfilter', 'factoidname', 'panose', 'shprslt',
])

/** Control words that stand for one character. */
export const RTF_SYMBOLS: Readonly<Record<string, string>> = Object.freeze({
  tab: ' ', line: '\n', emdash: '\u2014', endash: '\u2013', emspace: ' ', enspace: ' ', qmspace: ' ', bullet: '\u2022',
  lquote: '\u2018', rquote: '\u2019', ldblquote: '\u201c', rdblquote: '\u201d', softline: '\n',
})

/** Control symbols that stand for one character: a non-breaking space, a non-breaking hyphen, an optional hyphen. */
export const RTF_CONTROL_SYMBOLS: Readonly<Record<string, string>> = Object.freeze({
  '~': ' ', _: '-', '-': '', '{': '{', '}': '}', '\\': '\\',
})

/** Font character sets → the encoding their bytes are written in. The plain ones (0, 1) follow the document's code page. */
export const RTF_CHARSETS: Readonly<Record<number, string>> = Object.freeze({
  77: 'macintosh', 128: 'shift_jis', 129: 'euc-kr', 134: 'gbk', 136: 'big5', 161: 'windows-1253',
  162: 'windows-1254', 163: 'windows-1258', 177: 'windows-1255', 178: 'windows-1256', 186: 'windows-1257',
  204: 'windows-1251', 222: 'windows-874', 238: 'windows-1250',
})

/** Code pages `\ansicpg` names → encodings. */
export const RTF_CODE_PAGES: Readonly<Record<number, string>> = Object.freeze({
  866: 'ibm866', 874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 1250: 'windows-1250',
  1251: 'windows-1251', 1252: 'windows-1252', 1253: 'windows-1253', 1254: 'windows-1254', 1255: 'windows-1255',
  1256: 'windows-1256', 1257: 'windows-1257', 1258: 'windows-1258', 10000: 'macintosh', 65001: 'utf-8',
})

export const RTF_DEFAULT_ENCODING = 'windows-1252'

/** One control word: its letters, its number, and the one space that ends it. */
export const RTF_CONTROL_WORD = /([a-zA-Z]{1,32})(-?\d{1,10})? ?/y
