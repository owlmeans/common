
import type { spawn as nodeSpawn } from 'node:child_process'
import type { SlotCommandPayload, TargetIntegrityReport, TargetPaths, TestLevel } from '@owlmeans/viable-common'

/** How far the boot got. `ready` is the only success. */
// Kept as a type: a union of literal phases.
export type BootCheckPhase = 'build' | 'schema' | 'boot' | 'ready'

export interface BootCheckReport {
  ok: boolean
  phase: BootCheckPhase
  /** The classifier's reason plus the captured startup log, or null when the boot succeeded. */
  error: string | null
  dbOk?: boolean
}

export interface TargetHealthReading {
  /** The target says it is serving. */
  ready: boolean
  /** No amount of waiting changes this answer — the caller must act. */
  terminal: boolean
  /** Human-readable cause, '' when ready. */
  reason: string
  /** The answer came from a process this connector did not start. */
  foreign: boolean
  /** The phase the target reported, when it reported one. */
  phase?: string
  dbOk?: boolean
  valkeyOk?: boolean
}

export interface BootCheckDeps {
  port: number
  /** Argv marker that tells this instance apart from the live one for process matching. */
  marker: string
  cwd: string
  env: Record<string, string>
  bootId: string
  /** Omitted to reuse the artifacts already on disk. */
  build?: () => Promise<string | null>
  readHealth?: (port: number, bootId: string, timeoutMs: number) => Promise<TargetHealthReading>
  spawn?: typeof nodeSpawn
  ddlWindowMs?: number
  readyWindowMs?: number
  readyPollMs?: number
  /** Whole-run cap, so a wedged boot cannot outlive the caller's deadline. */
  timeoutMs?: number
}

export interface BootCheckStatus {
  running: boolean
  startedAt: number | null
  report: BootCheckReport | null
}

export interface BootCheckJob {
  /** Start a check, or join the one already running. `true` when this call started it. */
  start: (run: () => Promise<BootCheckReport>) => boolean
  status: () => BootCheckStatus
  /** The running check, for the legacy blocking caller. */
  pending: () => Promise<BootCheckReport> | null
}

/** What `readSource` and friends answer with — the shape the platform's file helpers parse. */
export interface LocalSourceFile {
  path: string
  code?: string
}

export interface SourceListOptions {
  skipUIElements?: boolean
  excludes?: string[]
}

/** The shape a target's `/api/healtz` answers with. Every field is optional by contract. */
export interface TargetHealthBody {
  phase?: string
  error?: string
  bootId?: string
  db?: { ok?: boolean, error?: string, summary?: string }
  /**
   * The target's own verdict on its job queue store, reported exactly like `db`.
   *
   * Absent from every target that has no queue — most of them — so an omitted value means
   * "nothing to report", never "unhealthy".
   */
  valkey?: { ok?: boolean, error?: string, summary?: string }
}

export interface TargetHealthInput {
  /** Boot id handed to the current child; '' when none was minted. */
  bootId: string
  /** Whether a TCP connect to the port succeeded at all. */
  listening: boolean
  /** HTTP status of the answer; null when the request never completed. */
  status: number | null
  /** Parsed body, or null when there was none or it was not JSON. */
  body: TargetHealthBody | null
  /** Why the request failed, when it did. */
  failure?: string
}

export interface TargetHealthProbes {
  probe?: (port: number) => Promise<boolean>
  fetch?: typeof globalThis.fetch
  /** The worker answers the same contract at a path of its own. */
  path?: string
}

/**
 * One port block: every port a target run binds, shifted by one offset (`targetPortsHelper.plan`).
 *
 * The isolated library host runs several targets on one machine, each in a block of its own
 * (`k × TARGET_PORT_BLOCK`). Absent or `0` is today's ports exactly — every answer, record and
 * environment byte-identical to a helper built without it.
 */
export interface LocalPortOptions {
  /** What every port is shifted by: a non-negative integer, `0` (the default) being today's ports. */
  ports?: number
}

/** The endpoint a test process and a test stack's servers reach a model at (`VIABLE_MODEL_URL` / `_KEY`). */
export interface TestModelEndpoint {
  /** The OpenAI-compatible base, `/v1` included. */
  url: string
  /** The per-run token for {@link url} — never a provider key. */
  key: string
}

/**
 * What the local test commands (check jobs, the test stack) are given by the process that hosts the
 * executor. Every member is optional: without them a scripted run works and a proxied one is refused.
 */
export interface LocalTestOptions {
  /**
   * The module a level's `bun test` preloads. Default `@owlmeans/viable-test-kit/preload/<level>`,
   * resolved from the project's own dependencies; a spec points it at a file in its fixture.
   */
  preload?: (level: TestLevel) => string
  /**
   * The per-run relay a PROXIED run talks to (dev preview only, D4), asked once per stack or job (its
   * id is the scope). Absent: a proxied stack or job is refused as unavailable.
   */
  relay?: (scope: string) => TestModelEndpoint | Promise<TestModelEndpoint>
  /**
   * Gives back the token {@link relay} handed out for `scope`: called once when a proxied job that held
   * its own token ends (finished, stopped or timed out) and when a proxied stack is brought down or
   * fails — the token dies with the stack (§3.6). A failure is logged, never thrown.
   */
  release?: (scope: string) => void | Promise<void>
  /** The file of the personas' sign-in identities (the IAM mock's), handed to e2e runs. */
  identities?: string
  /** The Chromium flags e2e runs receive; default `TEST_CHROMIUM_ARGS`. */
  chromiumArgs?: string
  /** The run a stack's key prefix names (`<run>:<level>:`); default the stack's own id. */
  runId?: string
  /** How long a test stack may take to answer ready once its processes are spawned; default 120 s. */
  readyWindowMs?: number
}

export interface LocalSlotExecutorOptions extends LocalPortOptions {
  /** Where the executor's own diagnostics go. NEVER stdout for a stdio MCP server. */
  log?: (line: string) => void
  /** What the check-job and test-stack commands need from the hosting process. */
  tests?: LocalTestOptions
}

export interface LocalSlotExecutor {
  /** Answer one slot command against the local tree. */
  execute: (payload: SlotCommandPayload) => Promise<unknown>
  /** Which tree this directory holds, re-read per call. */
  layout: () => TargetPaths
  /** Whether the tree is still the generated application. */
  integrity: () => Promise<TargetIntegrityReport>
  dir: string
}

export interface RunOptions {
  cwd: string
  env?: Record<string, string>
  /** Answer with stdout alone on failure — what a type check's diagnostics are. */
  stdoutOnly?: boolean
}
