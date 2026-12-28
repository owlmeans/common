import type { MarkdownRun, MarkdownUtils } from './markdown/types.js'

export const createMarkdownUtils = (): MarkdownUtils => {
  const opener = (format: Omit<MarkdownRun, 'text'>): string => (format.bold ? '**' : '') + (format.italic ? '_' : '')
  const closer = (format: Omit<MarkdownRun, 'text'>): string => (format.italic ? '_' : '') + (format.bold ? '**' : '')

  const runs: MarkdownUtils['runs'] = given => {
    let out = ''
    let open = { bold: false, italic: false }
    const closeOpen = (): void => {
      const marker = closer(open)
      if (marker === '') return
      const kept = out.trimEnd()
      out = kept + marker + out.slice(kept.length)
    }
    for (const run of given) {
      if (run.text === '') continue
      if (run.text.trim() === '' || (run.bold === open.bold && run.italic === open.italic)) {
        out += run.text
        continue
      }
      closeOpen()
      open = { bold: run.bold, italic: run.italic }
      const body = run.text.trimStart()
      out += run.text.slice(0, run.text.length - body.length) + opener(open) + body
    }
    closeOpen()

    return out.replace(/\*\*\*\*|__/g, '')
  }

  const heading: MarkdownUtils['heading'] = (level, text) =>
    `${'#'.repeat(Math.min(Math.max(level, 1), 6))} ${text.replace(/\*\*/g, '').replace(/\n+/g, ' ')}`

  const table: MarkdownUtils['table'] = given => {
    const rows = given.filter(row => row.some(value => value !== ''))
    const head = rows[0]
    if (head == null) return ''
    const width = rows.reduce((most, row) => Math.max(most, row.length), 0)
    const cells = (row: readonly string[]): string =>
      `| ${Array.from({ length: width }, (_, at) => (row[at] ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ')).join(' | ')} |`

    return [
      cells(head.map(value => value.replace(/\*\*/g, ''))),
      `| ${Array.from({ length: width }, () => '---').join(' | ')} |`,
      ...rows.slice(1).map(cells),
    ].join('\n')
  }

  const join: MarkdownUtils['join'] = blocks => blocks.filter(block => block !== '').join('\n\n').replace(/\n{3,}/g, '\n\n').trim()

  return { runs, heading, table, join }
}

export const markdownUtils = createMarkdownUtils()
