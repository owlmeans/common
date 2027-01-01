import { TARGET_HEALTH_ROUTE } from '@owlmeans/viable-common'

/** The bytes of a probe ticket's secret (hex-encoded: twice as many characters, past the template's 32). */
export const TEST_PROBE_SECRET_BYTES = 32

/** How often the stack's health is read while it comes up. */
export const TEST_STACK_POLL_MS = 500

/**
 * How long a process of a stack may take to end by itself once the stack comes down, before it is killed. A stack's
 * servers hold nothing worth a graceful end — their schema, queue store and files are the stack's own and go with it —
 * and a run waits for every `down`, so they are not given a serving process's time.
 */
export const TEST_STACK_TERM_MS = 500

/** The worker's health path: `/healtz` on its own port. */
export const TEST_WORKER_HEALTH_PATH = `/${TARGET_HEALTH_ROUTE}`

/** The part name of the stack's one worker process. */
export const TEST_WORKER_PART = 'worker'

/** A stack id: `stack-` and twelve hex digits. */
export const TEST_STACK_ID_PATTERN = /^stack-[0-9a-f]{12}$/

/** The phases in which a stack holds the test ports. */
export const TEST_STACK_LIVE_PHASES: ReadonlySet<string> = new Set(['building', 'starting', 'ready'])

/** The secret a target's server seals its stored credentials with; the local test stack sets its own (F4.0-192). */
export const TEST_STACK_SECRET_ENV = 'APP_SECRET'

/** The file beside the stacks holding their sealing secret (`TEST_STACK_SECRET_ENV`), one per tree. */
export const TEST_STACK_SECRET_FILE = 'app-secret'

/** The most bytes of an exited process's log its failure reason quotes (the log's end). */
export const TEST_STACK_EXIT_LOG_TAIL = 2048

/** Where a stack's own copy of an app's browser bundle keeps the preview's while it is built in its place: `<web>.preview`. */
export const TEST_STACK_PARKED_SUFFIX = '.preview'

/**
 * A model provider's keys, blank in the servers of a proxied stack: the relay alone spends the owner's key there, within
 * its caps, and an application that reads a key past its model module finds none.
 */
export const TEST_STACK_PROVIDER_KEYS = Object.freeze(['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'] as const)

/** The share of its age a used stack has lost before that age is given again: a use a second writes no ticket a second. */
export const TEST_STACK_RENEW_SHARE = 0.1

/** How the schema of a stack is dropped on a machine that has only the tree: a script on the tree's own database driver. */
export const TEST_STACK_DROP_SCHEMA_ENV = 'TEST_STACK_DROP_SCHEMA'
export const TEST_STACK_DROP_SCRIPT = 'import pg from "pg"; '
  + 'const client = new pg.Client({ connectionString: process.env.DATABASE_URL }); await client.connect(); '
  + `try { await client.query("DROP SCHEMA IF EXISTS \\"" + process.env.${TEST_STACK_DROP_SCHEMA_ENV} + "\\" CASCADE") } finally { await client.end() }`
export const TEST_STACK_DROP_TIMEOUT = 60_000
