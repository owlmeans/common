/** What a group sets, dropped when it closes. */
export interface RtfState {
  /** The group's text is not the document's. */
  skip: boolean
  /** The group is the font table, or one font of it. */
  fonts: boolean
  /** The font the text is written in. */
  font: number | null
  /** How many characters follow a `\u` as its stand-in for old readers. */
  standIn: number
  hidden: boolean
}
