/** A document property that names a tool or a file rather than the document. */
export const JUNK_TITLE = /^(untitled|document\s*\d*|microsoft (word|powerpoint|excel)\s*-.*|.*\.(pdf|docx?|pptx?|xlsx?|odt|rtf|pages|key|txt|md|html?))$/i

/** A title with fewer letters than this is a page number or a stamp. */
export const TITLE_MIN_LETTERS = 3

/** The longest title kept. */
export const TITLE_MAX_CHARS = 160

/** The Dublin Core title element of OOXML and OpenDocument properties. */
export const TITLE_ELEMENT = 'dc:title'
