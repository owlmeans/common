import type { NetworkPolicyOptions, PinnedFetch } from '@owlmeans/file-streams/fetch'
import type { DocumentKind, DocumentWarningKind } from './consts.js'

/** What a file says about itself. The bytes are read first; a claim only settles what they leave open. */
export interface DocumentClaims {
  /** The file's name — its extension tells Markdown from plain text. */
  name?: string
  /** The declared media type; a `charset` parameter names a text file's encoding. */
  mime?: string
}

export interface DocumentLimits {
  /** The largest file read. Default 25 MiB. */
  maxBytes: number
  /** The most bytes a packed document (docx, odt) may inflate to. Default 64 MiB. */
  maxExpandedBytes: number
  /** The most pages of a pdf read; the rest are named in a warning. Default 500. */
  maxPages: number
  /** The most characters returned; the cut is named in a warning. Default 1 000 000. */
  maxChars: number
}

export interface DocumentReadOptions extends DocumentClaims {
  limits?: Partial<DocumentLimits>
}

export interface DocumentWarning {
  kind: DocumentWarningKind
  /** `pages-without-text`: their numbers, the first page 1. */
  pages?: number[]
  /** `pages-cut`, `text-cut`, `hidden-text`: how many. */
  count?: number
  /** `encoding-guessed`: the encoding the text was read in. */
  encoding?: string
}

/** A document as text. */
export interface DocumentText {
  /** What the file is, told from its bytes. */
  kind: DocumentKind
  /** Markdown: headings, lists and tables where the format has them. A `.txt` stays as it is. */
  text: string
  /** How many pages the document has — a pdf only. */
  pages?: number
  /** The document's own title, else its first heading. */
  title?: string
  warnings: DocumentWarning[]
}

export interface DocumentUrlOptions extends DocumentReadOptions {
  /** From the request to the last byte. Default 20 000 ms. */
  timeoutMs?: number
  signal?: AbortSignal
  /** Sent with the request. */
  headers?: Record<string, string>
}

/** A document read from an address. */
export interface DocumentUrlText extends DocumentText {
  /** The address the document came from, after redirects. */
  url: string
}

export interface DocumentTextHelperOptions {
  limits?: Partial<DocumentLimits>
  /** What an address may reach: public http and https targets by default, each redirect checked again. */
  network?: NetworkPolicyOptions
  /** A ready pinned fetch instead of one built from `network`. */
  fetch?: PinnedFetch
}

/** Reads a document file, or the document behind an address, as text. */
export interface DocumentTextHelper {
  /**
   * The format is told from the bytes, then from the name and the media type. Throws a
   * `DocumentTextError` whose `failure` says why there is no text.
   */
  read: (bytes: Uint8Array, options?: DocumentReadOptions) => Promise<DocumentText>
  /** Fetches the address and reads the answer by its real type; an html page is reduced to its main text. */
  readUrl: (url: string | URL, options?: DocumentUrlOptions) => Promise<DocumentUrlText>
  /** The format of a file, or `null` when the package does not read it. */
  kindOf: (bytes: Uint8Array, claims?: DocumentClaims) => Promise<DocumentKind | null>
}
