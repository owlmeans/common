import { Defuddle } from 'defuddle/node'
import { parseHTML } from 'linkedom'
import TurndownService from 'turndown'
import { DamagedDocumentError, DocumentTooLargeError } from '../errors.js'
import { DocumentWarningKind } from '../consts.js'
import { textUtils } from '../utils/text.js'
import {
  HTML_ARTICLE_MIN_SHARE, HTML_ARTICLE_MIN_WORDS, HTML_CHARSET, HTML_CHROME, HTML_DROPPED, HTML_HEAD_BYTES, HTML_MAIN, HTML_MAX_BYTES,
  HTML_SCRIPTED_WORDS,
} from './html/consts.local.js'
import { titleHelper } from './title.js'
import type { DocumentReader } from './types.js'

/**
 * Html to Markdown. A FILE keeps everything it says; a page read from an address is reduced to its main
 * text — the article when it is one, else its main region without the menus around it.
 */
export const createHtmlReader = (): DocumentReader => {
  const wordsOf = (text: string): number => text.split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word)).length

  const turndown = (): TurndownService => {
    const service = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '_' })
    // Inline SVG is drawing, not text, and an unknown tag of the page keeps its words.
    service.remove(node => HTML_DROPPED.includes(node.nodeName.toLowerCase()) || node.nodeName.toLowerCase() === 'svg')

    return service
  }

  const tidy = (markdown: string): string => markdown.replace(/^([ \t]*)- {3}/gm, '$1- ').replace(/\n{3,}/g, '\n\n').trim()

  const documentOf = (html: string): Document => parseHTML(html).document as unknown as Document

  /** The article alone, on its own parse — the extractor edits the document it reads and is kept offline. */
  const article = async (html: string, url: string): Promise<{ text: string, title?: string } | null> => {
    try {
      const found = await Defuddle(documentOf(html), url, { markdown: true, useAsync: false })

      return { text: tidy(found.content), title: found.title }
    } catch {
      return null
    }
  }

  const main = async (html: string, url: string): Promise<{ text: string, title?: string }> => {
    const document = documentOf(html)
    const root = document.querySelector(HTML_MAIN) ?? document.body
    if (root == null) return { text: '' }
    if (root === document.body) Array.from(root.querySelectorAll(HTML_CHROME)).forEach(node => node.remove())
    const whole = tidy(turndown().turndown(root.innerHTML))
    const found = await article(html, url)
    const words = found != null ? wordsOf(found.text) : 0
    if (found != null && words >= HTML_ARTICLE_MIN_WORDS && words >= wordsOf(whole) * HTML_ARTICLE_MIN_SHARE) return found

    return { text: whole }
  }

  const read: DocumentReader['read'] = async (bytes, { limits, charset, url }) => {
    if (bytes.byteLength > Math.min(HTML_MAX_BYTES, limits.maxBytes)) throw new DocumentTooLargeError('bytes')
    const head = Buffer.from(bytes.subarray(0, HTML_HEAD_BYTES)).toString('latin1')
    const { text: html, guessed } = textUtils.decode(bytes, charset ?? HTML_CHARSET.exec(head)?.[1])
    try {
      const document = documentOf(html)
      const own = document.querySelector('title')?.textContent ?? undefined
      const scripted = document.querySelector('script') != null
      const { text, title: found } = url != null
        ? await main(html, url)
        : { text: tidy(turndown().turndown(document.body?.innerHTML ?? html)), title: undefined }
      const title = titleHelper.of(found ?? own, text)

      return {
        text,
        ...(title != null ? { title } : {}),
        scripted: scripted && wordsOf(text) < HTML_SCRIPTED_WORDS,
        warnings: guessed != null ? [{ kind: DocumentWarningKind.EncodingGuessed, encoding: guessed }] : [],
      }
    } catch {
      throw new DamagedDocumentError('html')
    }
  }

  return { read }
}

export const htmlReader = createHtmlReader()
