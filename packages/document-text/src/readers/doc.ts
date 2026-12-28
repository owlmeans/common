import WordExtractor from 'word-extractor'
import { DamagedDocumentError, EncryptedDocumentError } from '../errors.js'
import { cfbUtils } from '../utils/cfb.js'
import { markdownUtils } from '../utils/markdown.js'
import {
  DOC_CELL_MARK, DOC_ENCRYPTED_FLAG, DOC_FLAGS_OFFSET, DOC_HEADER_BYTES, DOC_MAIN_STREAM, DOC_TABLE_STREAMS, DOC_TEXT_AS_WRITTEN,
} from './doc/consts.local.js'
import type { WordDocument } from './doc/types.local.js'
import type { DocumentReader } from './types.js'

export const createDocReader = (): DocumentReader => {
  /** The container is checked before the extractor walks it: it follows a broken chain without end. */
  const check = (bytes: Uint8Array): void => {
    const streams = cfbUtils.open(bytes)
    const header = streams.head(DOC_MAIN_STREAM, DOC_HEADER_BYTES)
    if (header == null || header.length < DOC_HEADER_BYTES) throw new DamagedDocumentError('doc')
    DOC_TABLE_STREAMS.forEach(name => streams.head(name, 0))
    const flags = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint16(DOC_FLAGS_OFFSET, true)
    if ((flags & DOC_ENCRYPTED_FLAG) !== 0) throw new EncryptedDocumentError('doc')
  }

  /** Lines to blocks: a paragraph each, neighbouring table rows as one table. */
  const markdown = (text: string): string => {
    const blocks: string[] = []
    let rows: string[][] = []
    const closeTable = (): void => {
      if (rows.length > 0) blocks.push(markdownUtils.table(rows))
      rows = []
    }
    for (const line of text.split('\n')) {
      if (line.endsWith(DOC_CELL_MARK)) {
        rows.push(line.slice(0, -DOC_CELL_MARK.length).split(DOC_CELL_MARK).map(cell => cell.trim()))
        continue
      }
      closeTable()
      blocks.push(line.trimEnd())
    }
    closeTable()

    return markdownUtils.join(blocks)
  }

  const read: DocumentReader['read'] = async bytes => {
    check(bytes)
    try {
      const document: WordDocument = await new WordExtractor().extract(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength))
      const parts = [
        document.getHeaders({ includeFooters: false, ...DOC_TEXT_AS_WRITTEN }), document.getBody(DOC_TEXT_AS_WRITTEN),
        document.getTextboxes({ includeHeadersAndFooters: false, ...DOC_TEXT_AS_WRITTEN }),
        document.getFootnotes(DOC_TEXT_AS_WRITTEN), document.getEndnotes(DOC_TEXT_AS_WRITTEN),
      ]

      return { text: markdownUtils.join(parts.map(markdown)), warnings: [] }
    } catch {
      throw new DamagedDocumentError('doc')
    }
  }

  return { read }
}

export const docReader = createDocReader()
