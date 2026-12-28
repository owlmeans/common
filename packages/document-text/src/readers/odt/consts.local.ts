/** The parts of an OpenDocument text the reader needs. */
export const ODT_CONTENT = 'content.xml'
export const ODT_META = 'meta.xml'
export const ODT_MANIFEST = 'META-INF/manifest.xml'

/** The manifest element of an encrypted part. */
export const ODT_ENCRYPTION = 'manifest:encryption-data'

/** Elements whose content is not the document's text: removed text, comments, the drawn title of a frame. */
export const ODT_SKIPPED: ReadonlySet<string> = new Set([
  'text:tracked-changes', 'office:annotation', 'office:forms', 'svg:title', 'svg:desc', 'text:note-citation',
])

/** The most spaces one `text:s` stands for. */
export const ODT_MAX_SPACES = 64
