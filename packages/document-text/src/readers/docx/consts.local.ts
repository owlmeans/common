/** The parts of a `.docx` the reader needs. */
export const DOCX_DOCUMENT = 'word/document.xml'
export const DOCX_STYLES = 'word/styles.xml'
export const DOCX_NUMBERING = 'word/numbering.xml'
export const DOCX_PROPERTIES = 'docProps/core.xml'
export const DOCX_HEADER = /^word\/header\d*\.xml$/
export const DOCX_FOOTNOTES = /^word\/(?:foot|end)notes\.xml$/

/** Style ids and names that mean a heading, with their level (`Title` is level 0). */
export const DOCX_HEADING_STYLE = /^(?:heading\s*([1-9])|title)$/i

/** Run colours that hide text on a white page. */
export const DOCX_HIDDEN_COLOURS: ReadonlySet<string> = new Set(['FFFFFF', 'FEFEFE', 'FFFFFE'])

/** Half-points: text this small is not meant to be read. */
export const DOCX_HIDDEN_SIZE = 2

/**
 * Elements whose content is not the document's text: what a tracked change removed, and the copy of a
 * text box kept for old readers.
 */
export const DOCX_SKIPPED: ReadonlySet<string> = new Set(['mc:Fallback', 'w:del', 'w:moveFrom'])
