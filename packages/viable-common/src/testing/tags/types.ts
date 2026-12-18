/** A `<card>/<criterion>` ref, split. */
export interface CriterionRefParts {
  card: string
  criterion: string
}

/**
 * The criterion tags test names carry — `[AC:<card>/<criterion>]` — and the refs read back from them:
 * the one link from a test case to the criterion it proves.
 */
export interface CriteriaTagHelper {
  /** The tag of one criterion. Throws a `TypeError` for a card code or criterion id a tag cannot carry. */
  tag: (card: string, criterion: string) => string
  /** The `<card>/<criterion>` ref. Throws like {@link CriteriaTagHelper.tag}. */
  ref: (card: string, criterion: string) => string
  /**
   * The tag of one criterion, or `null` for a card code or criterion id a tag cannot carry — {@link CriteriaTagHelper.tag}
   * for a reader that skips what it cannot tag instead of failing.
   */
  tagOf: (card: string, criterion: string) => string | null
  /** The `<card>/<criterion>` ref, or `null` where {@link CriteriaTagHelper.ref} throws. */
  refOf: (card: string, criterion: string) => string | null
  /** A ref split back into its parts; `null` when it is not one. */
  parseRef: (ref: string) => CriterionRefParts | null
  /** Every ref tagged in `text`, in order, each once. */
  refsOf: (text: string) => string[]
  /**
   * A test-name pattern (`bun test -t`) that selects the tests tagged with any of `refs` — a regular
   * expression source, every ref escaped. Throws a `TypeError` for an empty list or a malformed ref.
   */
  namePattern: (refs: readonly string[]) => string
}
