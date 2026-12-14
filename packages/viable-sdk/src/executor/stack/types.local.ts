import type { ChildProcess } from 'node:child_process'
import type { AppDescriptor, TestAiMode, TestLevel, TestStack } from '@owlmeans/viable-common'
import type { LocalServer } from '../../run/types.js'
import type { TestModelEndpoint } from '../types.js'

/** Where a stack is in its life. */
export type TestStackPhase = 'building' | 'starting' | 'ready' | 'failed' | 'down'

/** One process a stack started: an app's api, or the worker. */
export interface TestStackProcess {
  /** The app's name, or `worker`. */
  part: string
  child: ChildProcess
  pid: number | undefined
  port: number
  bootId: string
  healthPath: string
  /** The process's log, absolute. */
  log: string
  exited: boolean
  exitCode: number | null
}

/** A stack in this process's memory. */
export interface TestStackRecord {
  stackId: string
  root: string
  ai: TestAiMode
  level: TestLevel
  apps: AppDescriptor[]
  phase: TestStackPhase
  error?: string
  stack?: TestStack
  model?: TestModelEndpoint
  processes: TestStackProcess[]
  server: LocalServer | null
  /** The probe ticket, absolute. */
  ticket: string
  /** The stack's directory, absolute. */
  dir: string
  startedAt: string
  /** Set by `down`: the bring-up stops at its next step and tears down what it started. */
  cancelled: boolean
  /** The bring-up is still running — a build may be writing the tree, so no other stack may start. */
  active: boolean
  /** The state file's writes, chained: a later phase is never overtaken by an earlier one's write. */
  persisting: Promise<void>
  /** The host's relay handed this stack a token (proxied): released at teardown. */
  relayed?: boolean
  /** The token was given back — teardown runs on several exit paths, the release once. */
  released?: boolean
}

/** What `stack.json` holds — what a later process can still say about a stack. */
export interface TestStackState {
  stackId: string
  ai: TestAiMode
  level: TestLevel
  apps: string[]
  phase: TestStackPhase
  error?: string
  stack?: TestStack
  pids: number[]
  startedAt: string
}
