/** The document formats the package reads. */
export enum DocumentKind {
  Markdown = 'md',
  Text = 'txt',
  Html = 'html',
  Pdf = 'pdf',
  /** Office Open XML: `.docx`, `.docm`, `.dotx`. */
  Docx = 'docx',
  /** The binary Word format: `.doc`, `.dot`. */
  Doc = 'doc',
  Rtf = 'rtf',
  Odt = 'odt',
}

/** Why a document gave no text — the `failure` of every error the package throws. */
export enum DocumentFailure {
  Unsupported = 'unsupported',
  Encrypted = 'encrypted',
  Empty = 'empty',
  TooLarge = 'too-large',
  Damaged = 'damaged',
  /** The address could not be read. */
  Address = 'address',
}

/** What an empty document turned out to be. */
export enum EmptyDocumentReason {
  /** The file has no bytes. */
  NoBytes = 'no-bytes',
  /** The document is well formed and holds no words. */
  NoText = 'no-text',
  /** Its pages are pictures: only character recognition could read them. */
  Scanned = 'scanned',
  /** A web page whose text is drawn by its script, not sent in its html. */
  Scripted = 'scripted',
}

/** Why an address gave no document; a refusal by status reads `status:<code>`. */
export enum DocumentAddressReason {
  /** Not an http or https address. */
  Url = 'url',
  /** The network policy does not allow the target (a private or internal address). */
  Refused = 'refused',
  Status = 'status',
  Timeout = 'timeout',
  Unreachable = 'unreachable',
}

/** What a reader left out or had to guess, beside the text it returned. */
export enum DocumentWarningKind {
  /** `pages` show something their text layer does not hold — a scan or a drawing. */
  PagesWithoutText = 'pages-without-text',
  /** Pages past the limit were not read; `count` is how many. */
  PagesCut = 'pages-cut',
  /** The text was cut at the limit; `count` is how many characters were left out. */
  TextCut = 'text-cut',
  /** The file names no encoding and is not UTF-8; `encoding` is the one the letters fit. */
  EncodingGuessed = 'encoding-guessed',
  /** The document hides `count` pieces of text from its reader; they are left out. */
  HiddenText = 'hidden-text',
}

/** The file extensions of each format, the usual one first. */
export const DOCUMENT_EXTENSIONS: Readonly<Record<DocumentKind, readonly string[]>> = Object.freeze({
  [DocumentKind.Markdown]: ['md', 'markdown'],
  [DocumentKind.Text]: ['txt', 'text'],
  [DocumentKind.Html]: ['html', 'htm', 'xhtml'],
  [DocumentKind.Pdf]: ['pdf'],
  [DocumentKind.Docx]: ['docx', 'docm', 'dotx', 'dotm'],
  [DocumentKind.Doc]: ['doc', 'dot'],
  [DocumentKind.Rtf]: ['rtf'],
  [DocumentKind.Odt]: ['odt', 'ott'],
})

/** The media type of each format. */
export const DOCUMENT_MIMES: Readonly<Record<DocumentKind, string>> = Object.freeze({
  [DocumentKind.Markdown]: 'text/markdown',
  [DocumentKind.Text]: 'text/plain',
  [DocumentKind.Html]: 'text/html',
  [DocumentKind.Pdf]: 'application/pdf',
  [DocumentKind.Docx]: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  [DocumentKind.Doc]: 'application/msword',
  [DocumentKind.Rtf]: 'application/rtf',
  [DocumentKind.Odt]: 'application/vnd.oasis.opendocument.text',
})
