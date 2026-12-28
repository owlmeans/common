import { XML_ATTRIBUTE, XML_ENTITIES, XML_MAX_CODE_POINT, XML_NAME, XML_REFERENCE, XML_TAG_MAX_CHARS } from './xml/consts.local.js'
import type { XmlToken, XmlUtils } from './xml/types.js'

export const createXmlUtils = (): XmlUtils => {
  const charOf = (code: number, whole: string): string => Number.isFinite(code) && code <= XML_MAX_CODE_POINT
    ? String.fromCodePoint(code)
    : whole

  const decode: XmlUtils['decode'] = text => !text.includes('&') ? text : text.replace(XML_REFERENCE, (whole, ref: string) => {
    if (ref.startsWith('#x')) return charOf(Number.parseInt(ref.slice(2), 16), whole)
    if (ref.startsWith('#')) return charOf(Number.parseInt(ref.slice(1), 10), whole)

    return XML_ENTITIES[ref] ?? whole
  })

  const attrsOf = (source: string): Record<string, string> => {
    const attrs: Record<string, string> = {}
    if (source === '' || source.length > XML_TAG_MAX_CHARS) return attrs
    for (const match of source.matchAll(XML_ATTRIBUTE)) attrs[match[1]!] = decode(match[2] ?? match[3] ?? '')

    return attrs
  }

  const textOf = (text: string): XmlToken => ({ kind: 'text', name: '', attrs: {}, text })

  /** Where the tag opened at `from` ends, a `>` inside a quoted value passed over; -1 when it never does. */
  const tagEnd = (xml: string, from: number): number => {
    let quote = ''
    for (let at = from; at < xml.length; at++) {
      const char = xml[at]!
      if (quote !== '') {
        if (char === quote) quote = ''
      } else if (char === '"' || char === "'") quote = char
      else if (char === '>') return at
    }

    return -1
  }

  const tagOf = (body: string): XmlToken | null => {
    const closing = body.startsWith('/')
    const inner = closing ? body.slice(1) : body
    const name = XML_NAME.exec(inner.length > XML_TAG_MAX_CHARS ? inner.slice(0, XML_TAG_MAX_CHARS) : inner)?.[0]
    if (name == null) return null
    if (closing) return { kind: 'close', name, attrs: {}, text: '' }

    return { kind: inner.endsWith('/') ? 'empty' : 'open', name, attrs: attrsOf(inner.slice(name.length)), text: '' }
  }

  const walk: XmlUtils['walk'] = (xml, onToken) => {
    let at = 0
    while (at < xml.length) {
      const open = xml.indexOf('<', at)
      const text = xml.slice(at, open < 0 ? xml.length : open)
      if (text !== '') onToken(textOf(decode(text)))
      if (open < 0) return

      if (xml.startsWith('<!--', open)) {
        const end = xml.indexOf('-->', open + 4)
        if (end < 0) return
        at = end + 3
      } else if (xml.startsWith('<![CDATA[', open)) {
        const end = xml.indexOf(']]>', open + 9)
        if (end < 0) return
        onToken(textOf(xml.slice(open + 9, end)))
        at = end + 3
      } else if (xml.startsWith('<?', open)) {
        const end = xml.indexOf('?>', open + 2)
        if (end < 0) return
        at = end + 2
      } else {
        const end = tagEnd(xml, open + 1)
        if (end < 0) return
        const token = xml[open + 1] === '!' ? null : tagOf(xml.slice(open + 1, end))
        if (token != null) onToken(token)
        at = end + 1
      }
    }
  }

  return { walk, decode }
}

export const xmlUtils = createXmlUtils()
