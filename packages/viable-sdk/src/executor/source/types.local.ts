import type { SearchSourcesArgs, SearchSourcesResult, SourceQuery } from '@owlmeans/viable-common'

export interface SourceSearch {
  search: (args: SearchSourcesArgs) => Promise<SearchSourcesResult>
}

/** The globs of a search, read from the project's root. */
export interface SourceGlobHelper {
  /** A glob without a folder matches a name at any depth; `null` for one that is not supported. */
  read: (glob: string, root: string) => string | null
}

/** The files a search may read. */
export interface SourceListing {
  paths: string[]
  /** Every folder was listed. */
  complete: boolean
}

/** One file as a search reads it. */
export interface SearchedFile {
  /** Absent for a file that is not searched. */
  text?: string
  /** Not searched, though it may hold what is looked for. */
  missed?: boolean
  /** Deleted since it was listed. */
  gone?: boolean
}

/** Decides which lines of a text a query matches, never holding this process up. */
export interface LineMatcher {
  /** The query as `sourceTextHelper.hitsOf` runs it on this text; `null` when it could not be decided in time. */
  patternFor: (text: string) => Promise<RegExp | null>
  /** Too many texts could not be decided: the query is not worth trying further. */
  spent: () => boolean
  close: () => void
}

export interface LineMatcherHelper {
  /** Reads a query; why it cannot be used, when it cannot. */
  open: (query: SourceQuery, until: number) => Promise<LineMatcher | string>
}

export interface PatternQuestion {
  source: string
  flags: string
  lines: string[]
}

/**
 * Regular expressions run in a process of their own, which can be killed. Nothing else stops one that
 * backtracks without end: it blocks its thread, and Bun cannot terminate a worker that is inside one.
 */
export interface PatternProbe {
  /** The indexes of the lines that match; `null` when there was no answer within `ms`. A pattern that cannot be read matches none. */
  ask: (question: PatternQuestion, ms: number) => Promise<number[] | null>
  close: () => void
}

/** The running process and the lines it answers. */
export interface ProbeProcess {
  ask: (line: string) => void
  /** Its next line; `null` when none came within `ms`, or it ended. */
  answer: (ms: number) => Promise<string | null>
  kill: () => void
}

/** A file read as text. */
export interface TextFile {
  text: string
  bytes: Buffer
}
