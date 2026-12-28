import type { MarkdownRun } from '../../utils/markdown/types.js'

/** One paragraph while the walk reads it: its style, heading level, list membership and runs. */
export interface DocxParagraph {
  style: string
  /** The heading level, 0 the title. */
  level: number | null
  list: { ilvl: number, numId: string } | null
  runs: MarkdownRun[]
}

export interface DocxRun extends MarkdownRun {
  hidden: boolean
}

/** A paragraph and the run open in it — a text box holds paragraphs INSIDE a run. */
export interface DocxFrame {
  paragraph: DocxParagraph
  run: DocxRun | null
  inRunProps: boolean
  inText: boolean
}

/** The styles and lists the parts beside the document define. */
export interface DocxNotes {
  /** Style id → heading level, 0 the title. */
  headings: ReadonlyMap<string, number>
  /** List id → whether its first level is a bullet. */
  bullets: ReadonlyMap<string, boolean>
}

/** One part (`document.xml`, a page header) read. */
export interface DocxPart {
  blocks: string[]
  hidden: string[]
}
