/** The root streams of a binary Word file. */
export const DOC_MAIN_STREAM = 'WordDocument'
export const DOC_TABLE_STREAMS: readonly string[] = Object.freeze(['0Table', '1Table'])

/** The stream a password-protected docx or odt is wrapped in. */
export const ENCRYPTED_PACKAGE_STREAM = 'EncryptedPackage'

/** Where the main stream's header keeps its flags, and the flag of an encrypted text. */
export const DOC_FLAGS_OFFSET = 0x0a
export const DOC_ENCRYPTED_FLAG = 0x0100

/** Enough of the main stream to read its header. */
export const DOC_HEADER_BYTES = 32

/** The separator of table cells in the text the extractor returns; a row ends with one. */
export const DOC_CELL_MARK = '\t'

/** Dashes, quotation marks and spaces stay the ones the document holds; the extractor's default makes them plain. */
export const DOC_TEXT_AS_WRITTEN = Object.freeze({ filterUnicode: false })
