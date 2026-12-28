import type { DocumentClaims } from '../types.js'
import type { DocumentKind } from '../consts.js'

/** What a file's bytes and claims make of it. */
export interface DocumentFormat {
  /** `null` — a format the package does not read. */
  kind: DocumentKind | null
  /** The document is wrapped in a password container. */
  locked: boolean
  /** The extension the bytes call for, when they name a format. */
  detected?: string
}

/** Tells a document's format: the bytes first, the claims where the bytes leave it open. */
export interface FormatHelper {
  of: (bytes: Uint8Array, claims?: DocumentClaims) => Promise<DocumentFormat>
  /** The `charset` of a media type. */
  charsetOf: (mime: string | undefined) => string | undefined
}
