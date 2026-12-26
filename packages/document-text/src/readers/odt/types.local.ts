export interface OdtParagraph {
  /** The heading level, 1 the highest; `null` for a paragraph. */
  level: number | null
  text: string
}
