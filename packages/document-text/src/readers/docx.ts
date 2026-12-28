import { DamagedDocumentError } from '../errors.js'
import { DocumentWarningKind } from '../consts.js'
import { markdownUtils } from '../utils/markdown.js'
import { textUtils } from '../utils/text.js'
import { xmlUtils } from '../utils/xml.js'
import type { XmlToken } from '../utils/xml/types.js'
import { zipUtils } from '../utils/zip.js'
import {
  DOCX_DOCUMENT, DOCX_FOOTNOTES, DOCX_HEADER, DOCX_HEADING_STYLE, DOCX_HIDDEN_COLOURS, DOCX_HIDDEN_SIZE, DOCX_NUMBERING,
  DOCX_PROPERTIES, DOCX_SKIPPED, DOCX_STYLES,
} from './docx/consts.local.js'
import type { DocxFrame, DocxNotes, DocxParagraph, DocxPart } from './docx/types.local.js'
import { titleHelper } from './title.js'
import type { DocumentReader } from './types.js'

/** OOXML to Markdown — the parts are read out of the zip and walked once. */
export const createDocxReader = (): DocumentReader => {
  const levelOfName = (name: string): number | null => {
    const match = DOCX_HEADING_STYLE.exec(name.trim())
    if (match == null) return null

    return match[1] != null ? Number(match[1]) : 0
  }

  const outlineLevel = (token: XmlToken): number | null => {
    const level = Number(token.attrs['w:val'])

    return Number.isInteger(level) && level >= 0 && level < 9 ? level + 1 : null
  }

  /** Style id → heading level, from the style's id, name or outline level. */
  const headingStyles = (styles: string): Map<string, number> => {
    const levels = new Map<string, number>()
    let current: string | null = null
    xmlUtils.walk(styles, token => {
      if (token.name === 'w:style') {
        current = token.kind === 'open' ? token.attrs['w:styleId'] ?? null : null
        const level = levelOfName(current ?? '')
        if (current != null && level != null) levels.set(current, level)
      } else if (current != null && token.kind !== 'close') {
        const level = token.name === 'w:name' ? levelOfName(token.attrs['w:val'] ?? '')
          : token.name === 'w:outlineLvl' && !levels.has(current) ? outlineLevel(token) : null
        if (level != null) levels.set(current, level)
      }
    })

    return levels
  }

  /** List id → whether its first level is a bullet. */
  const bulletLists = (numbering: string): Map<string, boolean> => {
    const lists = new Map<string, boolean>()
    const abstract = new Map<string, boolean>()
    const at: { abstract: string | null, level: string | null, list: string | null } = { abstract: null, level: null, list: null }
    xmlUtils.walk(numbering, token => {
      const opened = token.kind === 'open'
      if (token.name === 'w:abstractNum') at.abstract = opened ? token.attrs['w:abstractNumId'] ?? null : null
      else if (token.name === 'w:lvl') at.level = opened ? token.attrs['w:ilvl'] ?? null : null
      else if (token.name === 'w:num') at.list = opened ? token.attrs['w:numId'] ?? null : null
      else if (token.kind === 'close') return
      else if (token.name === 'w:numFmt' && at.abstract != null && at.level === '0') {
        abstract.set(at.abstract, token.attrs['w:val'] === 'bullet')
      } else if (token.name === 'w:abstractNumId' && at.list != null) {
        lists.set(at.list, abstract.get(token.attrs['w:val'] ?? '') ?? true)
      }
    })

    return lists
  }

  const partOf = (xml: string, notes: DocxNotes): DocxPart => {
    const blocks: string[] = []
    const hidden: string[] = []
    const frames: DocxFrame[] = []
    // Tables: rows of cells of paragraph texts; a nested table flattens into its cell.
    const tables: string[][][] = []
    const cells: string[][] = []
    const counters = new Map<string, number>()
    let skipping = 0

    const listItem = (list: { ilvl: number, numId: string }, text: string): string => {
      const indent = '  '.repeat(Math.min(Math.max(list.ilvl, 0), 8))
      if (notes.bullets.get(list.numId) ?? true) return `${indent}- ${text}`
      const key = `${list.numId}:${list.ilvl}`
      const next = (counters.get(key) ?? 0) + 1
      counters.set(key, next)

      return `${indent}${next}. ${text}`
    }

    const paragraphText = (paragraph: DocxParagraph): string => {
      const text = markdownUtils.runs(paragraph.runs).trim()
      if (text === '') return ''
      if (paragraph.level != null) return markdownUtils.heading(paragraph.level + 1, text)
      if (paragraph.list != null) return listItem(paragraph.list, text)

      return text
    }

    const table = ({ kind, name }: XmlToken): boolean => {
      if (name === 'w:tbl') {
        if (kind === 'open') tables.push([])
        else if (kind === 'close') {
          const rows = tables.pop() ?? []
          const cell = cells[cells.length - 1]
          if (tables.length > 0 && cell != null) cell.push(rows.map(row => row.join(' / ')).join('; '))
          else blocks.push(markdownUtils.table(rows))
        }
        return true
      }
      if (name === 'w:tr') {
        if (kind === 'open') tables[tables.length - 1]?.push([])
        return true
      }
      if (name === 'w:tc') {
        if (kind === 'open') cells.push([])
        else if (kind === 'close') {
          const rows = tables[tables.length - 1]
          rows?.[rows.length - 1]?.push((cells.pop() ?? []).join(' ').trim())
        }
        return true
      }

      return false
    }

    const closeParagraph = (): void => {
      const frame = frames.pop()
      if (frame == null) return
      const cell = tables.length > 0 ? cells[cells.length - 1] : undefined
      if (cell == null) blocks.push(paragraphText(frame.paragraph))
      else cell.push(markdownUtils.runs(frame.paragraph.runs).trim())
    }

    const inParagraph = (frame: DocxFrame, { kind, name, attrs }: XmlToken): void => {
      const { paragraph } = frame
      if (kind === 'close') return
      if (name === 'w:pStyle') {
        paragraph.style = attrs['w:val'] ?? ''
        paragraph.level = notes.headings.get(paragraph.style) ?? levelOfName(paragraph.style)
      } else if (name === 'w:outlineLvl' && paragraph.level == null) {
        paragraph.level = outlineLevel({ kind, name, attrs, text: '' })
      } else if (name === 'w:ilvl') {
        paragraph.list = { ilvl: Number(attrs['w:val'] ?? 0) || 0, numId: paragraph.list?.numId ?? '' }
      } else if (name === 'w:numId') {
        const numId = attrs['w:val'] ?? ''
        paragraph.list = numId === '0' ? null : { ilvl: paragraph.list?.ilvl ?? 0, numId }
      }
    }

    const inRun = (frame: DocxFrame, { kind, name, attrs, text }: XmlToken): void => {
      const run = frame.run!
      if (name === 'w:rPr') frame.inRunProps = kind === 'open'
      else if (name === 'w:t') frame.inText = kind === 'open'
      else if (kind === 'text') {
        if (frame.inText) run.text += text
      } else if (kind === 'close') return
      else if (frame.inRunProps) {
        const on = attrs['w:val'] !== '0' && attrs['w:val'] !== 'false'
        if (name === 'w:b') run.bold = on
        else if (name === 'w:i') run.italic = on
        else if (name === 'w:vanish' || name === 'w:specVanish') run.hidden = on
        else if (name === 'w:color' && DOCX_HIDDEN_COLOURS.has((attrs['w:val'] ?? '').toUpperCase())) run.hidden = true
        else if (name === 'w:sz' && Number(attrs['w:val']) <= DOCX_HIDDEN_SIZE) run.hidden = true
      } else if (name === 'w:tab' || name === 'w:ptab') run.text += ' '
      else if (name === 'w:br' || name === 'w:cr') run.text += '\n'
      else if (name === 'w:noBreakHyphen') run.text += '-'
    }

    const onToken = (token: XmlToken): void => {
      if (DOCX_SKIPPED.has(token.name)) {
        if (token.kind === 'open') skipping++
        else if (token.kind === 'close') skipping = Math.max(0, skipping - 1)
        return
      }
      if (skipping > 0 || table(token)) return
      if (token.name === 'w:p') {
        if (token.kind === 'open') {
          frames.push({ paragraph: { style: '', level: null, list: null, runs: [] }, run: null, inRunProps: false, inText: false })
        } else if (token.kind === 'close') closeParagraph()
        return
      }
      const frame = frames[frames.length - 1]
      if (frame == null) return
      if (token.name === 'w:r') {
        if (frame.run != null && frame.run.text !== '') {
          if (frame.run.hidden) hidden.push(frame.run.text)
          else frame.paragraph.runs.push(frame.run)
        }
        frame.run = token.kind === 'open' ? { text: '', bold: false, italic: false, hidden: false } : null
        frame.inRunProps = false
        frame.inText = false
      } else if (frame.run != null) inRun(frame, token)
      else inParagraph(frame, token)
    }

    xmlUtils.walk(xml, onToken)

    return { blocks: blocks.filter(block => block !== ''), hidden: hidden.filter(text => text.trim() !== '') }
  }

  const read: DocumentReader['read'] = async (bytes, { limits }) => {
    const { parts } = await zipUtils.read(bytes, name => DOCX_HEADER.test(name) || DOCX_FOOTNOTES.test(name)
      || [DOCX_DOCUMENT, DOCX_STYLES, DOCX_NUMBERING, DOCX_PROPERTIES].includes(name), limits.maxExpandedBytes)
    const xmlOf = (name: string): string => {
      const part = parts.get(name)
      return part != null ? textUtils.decode(part).text : ''
    }
    if (!parts.has(DOCX_DOCUMENT)) throw new DamagedDocumentError('docx')

    const notes: DocxNotes = { headings: headingStyles(xmlOf(DOCX_STYLES)), bullets: bulletLists(xmlOf(DOCX_NUMBERING)) }
    const body = partOf(xmlOf(DOCX_DOCUMENT), notes)
    const blocksOf = (names: RegExp): string[] => [...parts.keys()].filter(name => names.test(name)).sort()
      .flatMap(name => partOf(xmlOf(name), notes).blocks)
    // A page header often holds what names the document (a letterhead, a person's contacts) — once, on top.
    const headers = [...new Set(blocksOf(DOCX_HEADER))].filter(block => textUtils.letters(block) > 0 && !body.blocks.includes(block))
    const text = markdownUtils.join([...headers, ...body.blocks, ...blocksOf(DOCX_FOOTNOTES)])
    const title = titleHelper.of(titleHelper.property(xmlOf(DOCX_PROPERTIES)), text)

    return {
      text,
      ...(title != null ? { title } : {}),
      warnings: body.hidden.length > 0 ? [{ kind: DocumentWarningKind.HiddenText, count: body.hidden.length }] : [],
    }
  }

  return { read }
}

export const docxReader = createDocxReader()
