import { SOURCE_TOOL_LIMITS } from './consts.js'
import type { FailedEdit, NearestPassage, SourceEdit, SourceHit, SourceTextHelper } from './source/types.js'

export const createSourceTextHelper = (): SourceTextHelper => {
  const { maxContext, maxHits, maxLineChars, maxLines } = SOURCE_TOOL_LIMITS

  const linesOf = (text: string): string[] => {
    if (text === '') return []
    const lines = text.split(/\r?\n/)
    return lines.at(-1) === '' ? lines.slice(0, -1) : lines
  }

  const shown = (line: string): string => line.length > maxLineChars ? `${line.slice(0, maxLineChars)}…` : line

  const compile: SourceTextHelper['compile'] = ({ query, regex, caseSensitive }) => {
    if (query === '') return 'the query is empty'
    try {
      const pattern = new RegExp(regex === true ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), caseSensitive === true ? '' : 'i')
      return pattern.test('') ? 'the query matches everything' : pattern
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }

  const hitsOf: SourceTextHelper['hitsOf'] = (text, pattern, context = 0, max = maxHits) => {
    const around = Math.min(Math.max(0, context), maxContext)
    const lines = linesOf(text)
    const hits: SourceHit[] = []
    for (let index = 0; index < lines.length && hits.length < max; index++) {
      if (!pattern.test(lines[index])) continue
      hits.push({
        line: index + 1,
        text: shown(lines[index]),
        ...(around > 0 ? {
          before: lines.slice(Math.max(0, index - around), index).map(shown),
          after: lines.slice(index + 1, index + 1 + around).map(shown),
        } : {}),
      })
    }
    return hits
  }

  const slice: SourceTextHelper['slice'] = (text, from = 1, count = maxLines) => {
    const lines = linesOf(text)
    if (lines.length === 0) return { text: '', from: 0, to: 0, total: 0 }
    const first = Math.min(Math.max(1, Math.trunc(from)), lines.length)
    const last = Math.min(lines.length, first + Math.min(Math.max(1, Math.trunc(count)), maxLines) - 1)
    return { text: lines.slice(first - 1, last).join('\n'), from: first, to: last, total: lines.length }
  }

  const squeeze = (line: string): string => line.trim().replace(/\s+/g, ' ')

  /** The window of the file that shares the most lines with what was looked for. */
  const nearestOf = (text: string, find: string): NearestPassage | undefined => {
    const lines = text.split('\n')
    const wanted = find.split('\n').map(squeeze).filter(line => line !== '')
    if (wanted.length === 0) return undefined
    const height = Math.max(1, find.replace(/\n$/, '').split('\n').length)
    let best = { at: -1, score: 0 }
    for (let at = 0; at < lines.length; at++) {
      const held = new Set(lines.slice(at, at + height).map(squeeze))
      const score = wanted.filter(line => held.has(line)).length
      // The window that starts at the first wanted line is preferred among equals.
      if (score > best.score || (score === best.score && score > 0 && squeeze(lines[best.at]) !== wanted[0] && squeeze(lines[at]) === wanted[0])) {
        best = { at, score }
      }
    }
    if (best.at < 0) return undefined
    const passage = lines.slice(best.at, best.at + height)
    return {
      line: best.at + 1,
      text: passage.map(shown).join('\n'),
      differs: squeeze(passage.join('\n')) === squeeze(find) ? 'whitespace' : 'text',
    }
  }

  const countOf = (text: string, find: string): number => text.split(find).length - 1

  const edit: SourceTextHelper['edit'] = (text, edits) => {
    const crlf = text.includes('\r\n')
    const unix = (value: string): string => value.replace(/\r\n/g, '\n')
    let current = crlf ? unix(text) : text
    const fail = (index: number, reason: FailedEdit['reason'], count: number, find: string): { failed: FailedEdit } => {
      const nearest = reason === 'missing' ? nearestOf(current, find) : undefined
      return { failed: { index, reason, count, ...(nearest != null ? { nearest } : {}) } }
    }
    for (const [index, { find: raw, replace, all }] of (edits as SourceEdit[]).entries()) {
      const find = unix(raw)
      if (find === '') return fail(index, 'empty', 0, find)
      const count = countOf(current, find)
      if (count === 0) return fail(index, 'missing', 0, find)
      if (count > 1 && all !== true) return fail(index, 'ambiguous', count, find)
      current = current.split(find).join(unix(replace))
    }
    return { text: crlf ? current.replace(/\n/g, '\r\n') : current }
  }

  const isText: SourceTextHelper['isText'] = head => !head.includes('\u0000')

  return { compile, hitsOf, slice, edit, isText }
}

export const sourceTextHelper = createSourceTextHelper()
