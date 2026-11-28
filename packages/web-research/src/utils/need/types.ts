/** One key word of a need and the forms a text may spell it with (`serve` → `server`, `handler`, …). */
export interface NeedTerm {
  /** The need's own word, singular and lower-case. */
  word: string
  /** The word and its forms, singular and lower-case. */
  forms: string[]
}

/**
 * Whether what was read about a package shows a need — deterministic: a model reads nothing here.
 * Package research studies a package's own code when its documentation does not show the need,
 * however long that documentation is.
 */
export interface NeedUtils {
  /**
   * The need's key words in its own order — stop words, numbers and one- or two-letter words out, each
   * singular with its known forms (`http` → `request`, `response`, `fetch`, `streamable`), at most `NEED_TERMS_MAX`.
   */
  terms: (need: string) => NeedTerm[]
  /** A text as the lower-case singular words it is spelled with — camel case and acronyms split. */
  words: (text: string) => string[]
  /**
   * Whether the text SHOWS the need: one code block of it (fenced) names all but one of the need's first
   * `NEED_CORE_TERMS` key words (both when it has two, the one when it has one). Prose never shows how.
   */
  covers: (text: string, terms: readonly NeedTerm[]) => boolean
  /**
   * Whether usage notes say their sources lack the API — signatures or declarations missing, or the
   * sources not showing how.
   */
  lacksApi: (notes: string) => boolean
}
