import type { DocumentLimits, DocumentWarning } from '../types.js'

/** What a reader is given beside the bytes. */
export interface ReaderContext {
  limits: DocumentLimits
  /** The encoding the media type declares. */
  charset?: string
  /** The address the bytes came from: an html page is then reduced to its main text. */
  url?: string
}

/** What one format's reader returns. */
export interface DocumentReading {
  text: string
  title?: string
  /** How many pages the document has. */
  pages?: number
  /** Every page of the document is a picture. */
  scanned?: boolean
  /** The page draws its text with a script. */
  scripted?: boolean
  warnings: DocumentWarning[]
}

/** One format to Markdown. Throws a `DocumentTextError`; a document without words is an empty `text`. */
export interface DocumentReader {
  read: (bytes: Uint8Array, context: ReaderContext) => Promise<DocumentReading>
}
