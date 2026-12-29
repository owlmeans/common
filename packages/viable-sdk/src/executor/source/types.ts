import type {
  ApplyEditsArgs, ApplyEditsResult, HashFilesArgs, HashFilesResult, ReadRangeArgs, ReadRangeResult,
  SearchSourcesArgs, SearchSourcesResult, WriteFileIfArgs, WriteFileIfResult,
} from '@owlmeans/viable-common'
import type { GlobHelper } from '../glob/types.js'
import type { TreeFileHelper } from '../tree-file/types.js'

/** What the source tools need of the executor that answers them: a laptop's and a slot's differ only in these. */
export interface SourceToolsHost {
  /** The project's root, as callers may prefix a path with it. */
  root: string
  files: TreeFileHelper
  list: GlobHelper['list']
  /** What a command is refused with: `reason` says why in words a person can read. */
  refused: (reason: string) => Error
  /** How long a search looks, ms; by default until shortly before the command's own deadline. */
  searchMs?: number
}

/** The source commands (`SlotFileCommand.SearchSources` … `ApplyEdits`) on one tree, each answering its own wire shape. */
export interface SourceToolsHelper {
  searchSources: (args: SearchSourcesArgs) => Promise<SearchSourcesResult>
  /** Refuses a binary file, a file over `SLOT_BINARY_MAX_BYTES` and anything but a regular file. */
  readRange: (args: ReadRangeArgs) => Promise<ReadRangeResult>
  hashFiles: (args: HashFilesArgs) => Promise<HashFilesResult>
  writeFileIf: (args: WriteFileIfArgs) => Promise<WriteFileIfResult>
  /** Refuses what {@link readRange} does, and a file that is not UTF-8: writing it back would damage it. */
  applyEdits: (args: ApplyEditsArgs) => Promise<ApplyEditsResult>
}
