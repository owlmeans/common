import type WordExtractor from 'word-extractor'

type Extracted = Awaited<ReturnType<WordExtractor['extract']>>

/** Whether typographic dashes, quotation marks and spaces become plain ones. */
export interface WordTextOptions {
  filterUnicode?: boolean
}

/** An extracted document, its readers taking the options the package's typings leave out. */
export interface WordDocument extends Omit<Extracted, 'getBody' | 'getFootnotes' | 'getEndnotes' | 'getHeaders' | 'getTextboxes'> {
  getBody: (options?: WordTextOptions) => string
  getFootnotes: (options?: WordTextOptions) => string
  getEndnotes: (options?: WordTextOptions) => string
  getHeaders: (options?: WordTextOptions & { includeFooters?: boolean }) => string
  getTextboxes: (options?: WordTextOptions & { includeHeadersAndFooters?: boolean, includeBody?: boolean }) => string
}
