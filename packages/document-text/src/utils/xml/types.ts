export interface XmlToken {
  /** `open` `<a>`, `close` `</a>`, `empty` `<a/>`, `text` character data (entities decoded). */
  // A closed set of token shapes — a union is the honest type.
  kind: 'open' | 'close' | 'empty' | 'text'
  /** The qualified tag name (`w:p`); empty for text. */
  name: string
  /** Attributes by qualified name, entities decoded. */
  attrs: Record<string, string>
  /** The decoded text of a `text` token. */
  text: string
}

/**
 * A small, total XML tokenizer — enough for the office formats without a parser dependency. One pass,
 * linear in the input whatever it holds. Comments, processing instructions and doctypes are skipped
 * (so no entity is ever declared or fetched); CDATA is text.
 */
export interface XmlUtils {
  walk: (xml: string, onToken: (token: XmlToken) => void) => void
  /** `&amp;`, `&lt;`, `&#xa;`, `&#10;` … decoded. */
  decode: (text: string) => string
}
