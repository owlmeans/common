// Kept as a type: a closed string union.
/** What a hash stands for when there is no file. */
export type ExpectedContent = 'absent' | (string & {})

export interface SourceQuery {
  /** Literal text unless `regex`. */
  query: string
  regex?: boolean
  caseSensitive?: boolean
  /** Lines shown around a hit. */
  context?: number
}

export interface SearchSourcesArgs extends SourceQuery {
  /** Folders to search, from the project's root; the whole tree when absent. */
  dirs?: string[]
  /** Globs a file must match, and globs it must not. */
  include?: string[]
  exclude?: string[]
  maxHits?: number
}

export interface SourceHit {
  /** 1-based. */
  line: number
  text: string
  before?: string[]
  after?: string[]
}

export interface SourceFileHit extends SourceHit {
  path: string
}

export interface SearchSourcesResult {
  hits: SourceFileHit[]
  /** Files read. */
  files: number
  /** Files left out: too large, binary, or past the bound. */
  skipped: number
  /** Not everything that matches is here, or not every file was read. */
  truncated: boolean
  /** Why the query could not be used. */
  error?: string
}

export interface ReadRangeArgs {
  filePath: string
  /** 1-based first line; the first when absent. */
  from?: number
  lines?: number
}

export interface SourceSlice {
  text: string
  /** 1-based, both included; `0` for an empty file. */
  from: number
  to: number
  /** Lines of the whole file. */
  total: number
}

export interface ReadRangeResult extends Partial<SourceSlice> {
  /** Absent: there is no such file. */
  hash?: string
}

export interface HashFilesArgs {
  paths: string[]
}

export interface HashFilesResult {
  /** `null` for a file that does not exist. */
  hashes: Record<string, string | null>
}

export interface WriteFileIfArgs {
  filePath: string
  content: string
  /** The hash the writer read, or `absent` for a new file. */
  expect: ExpectedContent
}

export interface WriteFileIfResult {
  written: boolean
  /** The file's hash now. */
  hash: string | null
}

export interface SourceEdit {
  find: string
  replace: string
  /** Every occurrence instead of the only one. */
  all?: boolean
}

export interface ApplyEditsArgs {
  filePath: string
  expect: string
  edits: SourceEdit[]
}

/** The passage closest to one an edit looked for. */
export interface NearestPassage {
  line: number
  text: string
  /** What keeps it from being the same. */
  differs: 'whitespace' | 'text'
}

export interface FailedEdit {
  index: number
  reason: 'missing' | 'ambiguous' | 'empty'
  /** The occurrences found. */
  count: number
  nearest?: NearestPassage
}

export interface EditedSource {
  /** Absent when an edit could not be applied — then none is. */
  text?: string
  failed?: FailedEdit
}

export interface ApplyEditsResult {
  applied: boolean
  /** The file's hash now; `null` when it does not exist. */
  hash: string | null
  /** The file is not the one the writer read. */
  changed?: boolean
  failed?: FailedEdit
}

/** The text side of the source tools — the same in every executor, with no access to files. */
export interface SourceTextHelper {
  /** Reads a query; its message when it cannot be used. */
  compile: (query: SourceQuery) => RegExp | string
  hitsOf: (text: string, pattern: RegExp, context?: number, max?: number) => SourceHit[]
  slice: (text: string, from?: number, lines?: number) => SourceSlice
  /** Applies every edit or none, keeping the file's own line endings. */
  edit: (text: string, edits: SourceEdit[]) => EditedSource
  /** Text a person could read: no NUL in its head. */
  isText: (head: string) => boolean
}
