/** One run of a paragraph with the two emphases Markdown carries. */
export interface MarkdownRun {
  text: string
  bold: boolean
  italic: boolean
}

/** The Markdown pieces the office readers write. */
export interface MarkdownUtils {
  /** Runs joined, bold and italic as markers placed inside the whitespace they would otherwise wrap. */
  runs: (runs: readonly MarkdownRun[]) => string
  /** `## text` — level 1 is `#`, deeper than 6 stays 6; a heading carries no bold of its own. */
  heading: (level: number, text: string) => string
  /** The rows as a table, the first row its head. Empty rows are dropped; no row left is an empty string. */
  table: (rows: readonly (readonly string[])[]) => string
  /** The blocks one under the other. */
  join: (blocks: readonly string[]) => string
}
