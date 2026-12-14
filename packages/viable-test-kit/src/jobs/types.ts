import type { QueueDeclaration } from '@owlmeans/queue'

/** How the jobs part reaches the broker; every member read from the environment when absent. */
export interface TestJobsOptions {
  /** The broker; `VALKEY_URL` when absent. */
  url?: string
  /** The key prefix; `VALKEY_PREFIX` (the test stack's) when absent. */
  prefix?: string
  /** The project's queue registry (`queues` of its backend package); more can be added with `use`. */
  queues?: readonly QueueDeclaration[]
  /** How long `run` waits by default; `TEST_JOB_TIMEOUT_MS` when absent. */
  timeoutMs?: number
}

/** The request a job's processor is handed — the queued entrypoint call, minus what only HTTP means. */
export interface TestJobRequest {
  /** The body the job's protocol declares (the record the work is about: `{ id }`). */
  body?: unknown
  params?: Record<string, unknown>
  query?: Record<string, unknown>
  headers?: Record<string, string | undefined>
}

export interface TestJobRunOptions {
  /** How long to wait for the job to end; the part's default when absent. */
  timeoutMs?: number
  /** The queue to enqueue on; the one of the registry that declares the job when absent. */
  queue?: string
}

/** How one job ended. */
export interface TestJobResult<T = unknown> {
  /** The broker's job id. */
  id: string
  queue: string
  /** The job's name — its protocol's alias. */
  name: string
  /** `completed`, or `failed` when the processor threw or replied with an error. */
  state: 'completed' | 'failed'
  /** What the processor answered — a queued entrypoint's reply `value`, else its return value. */
  value?: T
  /** The reply's outcome word, when the processor gave one. */
  outcome?: string
  /** Why it failed: the processor's error, rebuilt as its original class where the broker could. */
  error?: Error
}

/**
 * Runs a named job of the project's job registry inside the test stack: enqueued on the stack's broker under
 * its key prefix, processed by the stack's own worker, awaited to its end.
 */
export interface TestJobsKit {
  /** Add queue declarations — the project's `queues` registry; a queue already given by name is kept. */
  use: (queues: readonly QueueDeclaration[]) => void
  /**
   * Enqueue the job (`job:…` alias, or its protocol) with `request` and wait until it ends. A failed job is a
   * result (`state: 'failed'`), never a throw. Throws `TestKitMisconfigured` without a broker, a prefix or a
   * queue declaring the job (naming the declared ones), and `TestJobTimeout` when it did not end in time.
   */
  run: <T = unknown>(job: string | { alias: string }, request?: TestJobRequest, opts?: TestJobRunOptions) => Promise<TestJobResult<T>>
  /** The job names the given queues declare, by queue. */
  declared: () => Record<string, string[]>
  /** Release the broker connections; idempotent. A later `run` connects again. */
  close: () => Promise<void>
}
