/** A page with fewer letters than this that shows a picture is a scan, whatever stamp it carries. */
export const PDF_STAMP_LETTERS = 12

/** Less of a page than this under pictures (a bullet, a logo) leaves an otherwise empty page blank. */
export const PDF_BLANK_PICTURED = 0.01

/** The error PDF.js throws for a document locked with a password. */
export const PDF_PASSWORD_ERROR = 'PasswordException'

/** A font PDF.js cannot load is a console line nobody reads; the text comes out the same. */
export const PDF_QUIET = Object.freeze({ verbosity: 0 })
