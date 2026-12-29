/** Where a search of the project's files may go. */
export interface SearchScopeHelper {
  /**
   * Of the folders a search names, the ones it enters only because they are named: inside ONE installed package, holding
   * those of one scope (what is built there is all there is to read), or among what the test runs kept.
   */
  namedOf: (folders: readonly string[]) => string[]
  /** No search enters this folder. `named` are the folders it may enter all the same. */
  closed: (folder: string, named?: readonly string[]) => boolean
}
