/** How a document's title is told. */
export interface TitleHelper {
  /** The `dc:title` of an office properties part. */
  property: (xml: string) => string | undefined
  /** `own` unless it names a tool or a file, else the first heading of the text. */
  of: (own: string | undefined, markdown: string) => string | undefined
}
