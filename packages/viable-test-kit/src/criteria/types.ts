/** Test names that carry the criteria they prove — the one link from a test case to a criterion. */
export interface TestCriteriaHelper {
  /**
   * A test name tagged with criteria of one card: `<title> [AC:<card>/<criterion>]…`. Throws a
   * `TypeError` for a card code or criterion id a tag cannot carry, or for no criteria at all.
   */
  name: (title: string, card: string, criteria: string | readonly string[]) => string
  /** A test name tagged with refs (`<card>/<criterion>`), each checked like `name`. */
  tagged: (title: string, refs: readonly string[]) => string
  /** The refs a test name carries, in order, each once. */
  refsOf: (name: string) => string[]
}
