import { createAddressReader } from './address.js'
import { DocumentKind, DocumentWarningKind, EmptyDocumentReason } from './consts.js'
import {
  DocumentTooLargeError, EmptyDocumentError, EncryptedDocumentError, UnsupportedDocumentError,
} from './errors.js'
import { formatHelper } from './format.js'
import { DOCUMENT_LIMITS } from './limits.js'
import { docReader } from './readers/doc.js'
import { docxReader } from './readers/docx.js'
import { htmlReader } from './readers/html.js'
import { odtReader } from './readers/odt.js'
import { pdfReader } from './readers/pdf.js'
import { markdownReader, textReader } from './readers/plain.js'
import { rtfReader } from './readers/rtf.js'
import type { DocumentReader, DocumentReading } from './readers/types.js'
import type { DocumentLimits, DocumentReadOptions, DocumentText, DocumentTextHelper, DocumentTextHelperOptions } from './types.js'
import { textUtils } from './utils/text.js'

const READERS: Readonly<Record<DocumentKind, DocumentReader>> = Object.freeze({
  [DocumentKind.Markdown]: markdownReader,
  [DocumentKind.Text]: textReader,
  [DocumentKind.Html]: htmlReader,
  [DocumentKind.Pdf]: pdfReader,
  [DocumentKind.Docx]: docxReader,
  [DocumentKind.Doc]: docReader,
  [DocumentKind.Rtf]: rtfReader,
  [DocumentKind.Odt]: odtReader,
})

export const createDocumentTextHelper = (options: DocumentTextHelperOptions = {}): DocumentTextHelper => {
  const address = createAddressReader(options)

  const limitsOf = (own: Partial<DocumentLimits> | undefined): DocumentLimits => ({ ...DOCUMENT_LIMITS, ...options.limits, ...own })

  const emptyReason = (reading: DocumentReading): EmptyDocumentReason => reading.scanned === true ? EmptyDocumentReason.Scanned
    : reading.scripted === true ? EmptyDocumentReason.Scripted : EmptyDocumentReason.NoText

  const readAs = async (bytes: Uint8Array, given: DocumentReadOptions, url?: string): Promise<DocumentText> => {
    const limits = limitsOf(given.limits)
    if (bytes.byteLength === 0) throw new EmptyDocumentError(EmptyDocumentReason.NoBytes)
    if (bytes.byteLength > limits.maxBytes) throw new DocumentTooLargeError('bytes')
    const { kind, locked, detected } = await formatHelper.of(bytes, given)
    if (locked) throw new EncryptedDocumentError(kind ?? undefined)
    if (kind == null) throw new UnsupportedDocumentError(detected)

    const charset = formatHelper.charsetOf(given.mime)
    const reading = await READERS[kind].read(bytes, {
      limits, ...(charset != null ? { charset } : {}), ...(url != null ? { url } : {}),
    })
    if (reading.scanned === true || textUtils.letters(reading.text) === 0) throw new EmptyDocumentError(emptyReason(reading))
    const { text, left } = textUtils.cut(reading.text, limits.maxChars)

    return {
      kind, text,
      ...(reading.pages != null ? { pages: reading.pages } : {}),
      ...(reading.title != null ? { title: reading.title } : {}),
      warnings: [...reading.warnings, ...(left > 0 ? [{ kind: DocumentWarningKind.TextCut, count: left }] : [])],
    }
  }

  const readUrl: DocumentTextHelper['readUrl'] = async (url, given = {}) => {
    const answer = await address.read(url, { ...given, maxBytes: limitsOf(given.limits).maxBytes })
    const name = given.name ?? answer.name
    const mime = given.mime ?? answer.mime
    const document = await readAs(answer.bytes, {
      limits: given.limits, ...(name != null ? { name } : {}), ...(mime != null ? { mime } : {}),
    }, answer.url)

    return { ...document, url: answer.url }
  }

  return {
    read: (bytes, given = {}) => readAs(bytes, given),
    readUrl,
    kindOf: async (bytes, claims) => (await formatHelper.of(bytes, claims)).kind,
  }
}

/** The reader with the default limits, reaching public addresses only. */
export const documentTextHelper = createDocumentTextHelper()
