import { DamagedDocumentError, EncryptedDocumentError } from '../errors.js'
import { markdownUtils } from '../utils/markdown.js'
import { textUtils } from '../utils/text.js'
import { xmlUtils } from '../utils/xml.js'
import type { XmlToken } from '../utils/xml/types.js'
import { zipUtils } from '../utils/zip.js'
import { ODT_CONTENT, ODT_ENCRYPTION, ODT_MANIFEST, ODT_MAX_SPACES, ODT_META, ODT_SKIPPED } from './odt/consts.local.js'
import type { OdtParagraph } from './odt/types.local.js'
import { titleHelper } from './title.js'
import type { DocumentReader } from './types.js'

/** OpenDocument text to Markdown — `content.xml` walked once. */
export const createOdtReader = (): DocumentReader => {
  const encrypted = (manifest: string): boolean => {
    let found = false
    xmlUtils.walk(manifest, token => { found ||= token.name === ODT_ENCRYPTION })

    return found
  }

  const blocksOf = (content: string): string[] => {
    const blocks: string[] = []
    const tables: string[][][] = []
    const cells: string[][] = []
    const paragraphs: OdtParagraph[] = []
    let lists = 0
    let skipping = 0

    const table = ({ kind, name }: XmlToken): boolean => {
      if (name === 'table:table') {
        if (kind === 'open') tables.push([])
        else if (kind === 'close') {
          const rows = tables.pop() ?? []
          const cell = cells[cells.length - 1]
          if (tables.length > 0 && cell != null) cell.push(rows.map(row => row.join(' / ')).join('; '))
          else blocks.push(markdownUtils.table(rows))
        }
        return true
      }
      if (name === 'table:table-row') {
        if (kind === 'open') tables[tables.length - 1]?.push([])
        return true
      }
      if (name === 'table:table-cell' || name === 'table:covered-table-cell') {
        const rows = tables[tables.length - 1]
        if (kind === 'open') cells.push([])
        else rows?.[rows.length - 1]?.push(kind === 'close' ? (cells.pop() ?? []).join(' ').trim() : '')
        return true
      }

      return false
    }

    const close = (paragraph: OdtParagraph | undefined): void => {
      const text = paragraph?.text.trim() ?? ''
      if (paragraph == null || text === '') return
      const cell = tables.length > 0 ? cells[cells.length - 1] : undefined
      if (cell != null) cell.push(text)
      else if (paragraph.level != null) blocks.push(markdownUtils.heading(paragraph.level, text))
      else blocks.push(lists > 0 ? `${'  '.repeat(Math.min(lists - 1, 8))}- ${text}` : text)
    }

    xmlUtils.walk(content, token => {
      const { kind, name, attrs } = token
      if (ODT_SKIPPED.has(name)) {
        if (kind === 'open') skipping++
        else if (kind === 'close') skipping = Math.max(0, skipping - 1)
        return
      }
      if (skipping > 0 || table(token)) return
      if (name === 'text:list') {
        lists = Math.max(0, lists + (kind === 'open' ? 1 : kind === 'close' ? -1 : 0))
      } else if (name === 'text:p' || name === 'text:h') {
        if (kind === 'open') paragraphs.push({ level: name === 'text:h' ? Number(attrs['text:outline-level'] ?? 1) || 1 : null, text: '' })
        else if (kind === 'close') close(paragraphs.pop())
      } else {
        const paragraph = paragraphs[paragraphs.length - 1]
        if (paragraph == null || kind === 'close') return
        // White space in the file is layout; the document's own is written as elements.
        if (kind === 'text') paragraph.text += token.text.replace(/\s+/g, ' ')
        else if (name === 'text:s') paragraph.text += ' '.repeat(Math.min(Number(attrs['text:c'] ?? 1) || 1, ODT_MAX_SPACES))
        else if (name === 'text:tab') paragraph.text += ' '
        else if (name === 'text:line-break') paragraph.text += '\n'
      }
    })

    return blocks
  }

  const read: DocumentReader['read'] = async (bytes, { limits }) => {
    const { parts } = await zipUtils.read(bytes, name => [ODT_CONTENT, ODT_META, ODT_MANIFEST].includes(name), limits.maxExpandedBytes)
    const xmlOf = (name: string): string => {
      const part = parts.get(name)
      return part != null ? textUtils.decode(part).text : ''
    }
    if (encrypted(xmlOf(ODT_MANIFEST))) throw new EncryptedDocumentError('odt')
    if (!parts.has(ODT_CONTENT)) throw new DamagedDocumentError('odt')
    const text = markdownUtils.join(blocksOf(xmlOf(ODT_CONTENT)))
    const title = titleHelper.of(titleHelper.property(xmlOf(ODT_META)), text)

    return { text, ...(title != null ? { title } : {}), warnings: [] }
  }

  return { read }
}

export const odtReader = createOdtReader()
