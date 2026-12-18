/** The five entities XML predefines, by name. */
export const XML_ENTITIES: Readonly<Record<string, string>> = Object.freeze({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })

/** A character or entity reference: `&#x…;`, `&#…;` or `&name;`. */
export const XML_CHARACTER_REFERENCE = /&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g

/**
 * One markup token of a JUnit file: a comment, a processing instruction, a CDATA section (its text in group 1), a
 * DOCTYPE, or a tag — `/` of a closing one (2), its name (3), its attributes (4) and `/` of a self-closing one (5).
 */
export const XML_TOKEN = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g
