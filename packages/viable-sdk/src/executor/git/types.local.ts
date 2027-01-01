import type {
  SlotGitCheckpointResult, SlotGitCheckpoints, SlotGitCommitInfo, SlotGitDropBranchResult, SlotGitRejoinResult,
} from '@owlmeans/viable-common'

import type { GitResult } from '../types.local.js'

/** The arguments of one command as they arrive: read, never trusted. */
export interface LocalGitArgs {
  branch?: unknown
  message?: unknown
  hash?: unknown
}

/** What the checkpoint family needs of the directory's git helper. */
export interface LocalGitRunner {
  dir: string
  /** One git command in the directory; `env` is added to its environment. */
  git: (args: string[], input?: string, env?: Record<string, string>) => Promise<GitResult>
  /** Commits out of a log written in `LOG_FORMAT`. */
  parse: (out: string) => SlotGitCommitInfo[]
}

/** The answers of the five commands over a branch kept beside the one the tree is on. */
export interface LocalCheckpoints {
  checkpoint: (args: LocalGitArgs) => Promise<SlotGitCheckpointResult>
  checkpoints: (args: LocalGitArgs) => Promise<SlotGitCheckpoints>
  restoreTo: (args: LocalGitArgs) => Promise<void>
  rejoin: (args: LocalGitArgs) => Promise<SlotGitRejoinResult>
  dropBranch: (args: LocalGitArgs) => Promise<SlotGitDropBranchResult>
}
