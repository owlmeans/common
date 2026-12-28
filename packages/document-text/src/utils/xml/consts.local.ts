/** The five predefined XML entities. */
export const XML_ENTITIES: Readonly<Record<string, string>> = Object.freeze({
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
})

/** An entity or a character reference. */
export const XML_REFERENCE = /&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[A-Za-z]{2,4});/g

/** The name a tag opens with. */
export const XML_NAME = /^[A-Za-z_][\w.:-]*/

/** One attribute inside a tag. */
export const XML_ATTRIBUTE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

/** The longest tag whose attributes are read — an office tag is short; a longer one keeps its name only. */
export const XML_TAG_MAX_CHARS = 64 * 1024

/** The highest code point a character reference may name. */
export const XML_MAX_CODE_POINT = 0x10ffff
