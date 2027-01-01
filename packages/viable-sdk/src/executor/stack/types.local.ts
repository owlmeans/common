import type { ChildProcess } from 'node:child_process'
import type { SlotAppClaim, TestAiMode, TestLevel, TestStack, TestStackTrouble } from '@owlmeans/viable-common'
import type { LocalServer } from '../../run/types.js'
import type { TestModelEndpoint } from '../types.js'
import type { TestStackIamSession } from './types.js'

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

/** A stack in a host's memory (its registry). */
export interface TestStackRecord {
  stackId: string
  root: string
  ai: TestAiMode
  level: TestLevel
  /** Whether the stack builds and serves its apps' browser bundles: false only when its caller said `web: false`. */
  web: boolean
  apps: SlotAppClaim[]
  /** The apis of their own that run with them (`TestStackPorts.apis`). */
  apis: SlotAppClaim[]
  /** The `TestStackUp` arguments as they came: the host's relay and sign-in read their own fields. */
  args: object
  phase: TestStackPhase
  error?: string
  stack?: TestStack
  model?: TestModelEndpoint
  processes: TestStackProcess[]
  server: LocalServer | null
  iam: TestStackIamSession | null
  /** The probe ticket, absolute. */
  ticket: string
  /** The stack's directory, absolute. */
  dir: string
  startedAt: string
  /** Set by `down` (and the maximum age): the bring-up stops at its next step and tears down what it started. */
  cancelled: boolean
  /** The bring-up is still running — a build may be writing the tree, so no other stack may start. */
  active: boolean
  /** The state file's writes, chained: a later phase is never overtaken by an earlier one's write. */
  persisting: Promise<void>
  /** What a job against the stack reaches its worker through (`TestStackEnv.backend`), the first app's queue store. */
  backend: Record<string, string>
  /** Takes the stack down at its maximum age; cleared by the teardown. */
  watchdog: NodeJS.Timeout | null
  /** When that is, epoch ms — moved on by each use of the ready stack. */
  until: number
  /** The probe ticket's secret, once written: a renewed ticket keeps it, so every header made over it stays good. */
  secret?: string
  /** The host's relay handed this stack a token (proxied): released at teardown. */
  relayed?: boolean
  /** The token was given back — teardown runs on several exit paths, the release once. */
  released?: boolean
  /** The variables its host calls secret (`TestStackPorts.secretNames`). */
  secretNames: readonly string[]
  /** The secret values of its servers' environments: taken out of everything their logs are quoted for. Never persisted. */
  secrets: Set<string>
  /** Of a failed stack: what its servers had reported before they were stopped. */
  trouble?: TestStackTrouble[]
}

/** What `stack.json` holds — what a later process can still say about a stack. */
export interface TestStackState {
  stackId: string
  ai: TestAiMode
  level: TestLevel
  apps: string[]
  phase: TestStackPhase
  error?: string
  /** What its servers reported (`TestStackRecord.trouble`), its secrets taken out already. */
  trouble?: TestStackTrouble[]
  stack?: TestStack
  pids: number[]
  startedAt: string
}
