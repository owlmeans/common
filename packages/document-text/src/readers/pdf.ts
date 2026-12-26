import { extractText, getDocumentProxy, getMeta, inspectPages } from 'unpdf'
import { DocumentWarningKind } from '../consts.js'
import { DamagedDocumentError, EncryptedDocumentError } from '../errors.js'
import type { DocumentWarning } from '../types.js'
import { markdownUtils } from '../utils/markdown.js'
import { textUtils } from '../utils/text.js'
import { PDF_BLANK_PICTURED, PDF_PASSWORD_ERROR, PDF_QUIET, PDF_STAMP_LETTERS } from './pdf/consts.local.js'
import { titleHelper } from './title.js'
import type { DocumentReader } from './types.js'

/** The text layer of a pdf, page by page (`unpdf`, the serverless PDF.js build). */
export const createPdfReader = (): DocumentReader => {
  const refusal = (error: unknown): Error => (error as { name?: string } | null)?.name === PDF_PASSWORD_ERROR
    ? new EncryptedDocumentError('pdf')
    : new DamagedDocumentError('pdf')

  /** The numbers of the pages that show a picture and hold no words. */
  const pictured = async (bytes: Uint8Array, thin: number[]): Promise<number[]> => {
    if (thin.length === 0) return []
    // A copy: PDF.js takes over the buffer it is handed.
    const { pages } = await inspectPages(new Uint8Array(bytes), { pages: thin })

    return thin.filter((_, at) => (pages[at]?.imageCoverage ?? 0) >= PDF_BLANK_PICTURED)
  }

  const read: DocumentReader['read'] = async (bytes, { limits }) => {
    const pdf = await getDocumentProxy(new Uint8Array(bytes), PDF_QUIET).catch(error => { throw refusal(error) })
    try {
      const total = pdf.numPages
      const numbers = Array.from({ length: Math.min(total, limits.maxPages) }, (_, at) => at + 1)
      const { text: texts } = await extractText(pdf, { pages: numbers, mergePages: false })
      const pages = texts.map(text => text.replace(/[ \t]+\n/g, '\n').trim())
      const thin = numbers.filter(number => textUtils.letters(pages[number - 1] ?? '') < PDF_STAMP_LETTERS)
      const scans = await pictured(bytes, thin)
      const text = markdownUtils.join(pages)
      const { info } = await getMeta(pdf)
      const own = typeof info?.Title === 'string' ? info.Title : undefined
      const title = titleHelper.of(own, text)
      const warnings: DocumentWarning[] = [
        ...(scans.length > 0 ? [{ kind: DocumentWarningKind.PagesWithoutText, pages: scans }] : []),
        ...(total > numbers.length ? [{ kind: DocumentWarningKind.PagesCut, count: total - numbers.length }] : []),
      ]

      return { text, pages: total, scanned: scans.length === numbers.length, ...(title != null ? { title } : {}), warnings }
    } catch (error) {
      throw refusal(error)
    } finally {
      await pdf.cleanup().catch(() => undefined)
    }
  }

  return { read }
}

export const pdfReader = createPdfReader()
