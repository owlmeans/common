import { TARGET_HEALTH_ROUTE } from '@owlmeans/viable-common'

/** The bytes of a probe ticket's secret (hex-encoded: twice as many characters, past the template's 32). */
export const TEST_PROBE_SECRET_BYTES = 32

/** How long a probe ticket admits anything: it is removed at `down` long before. */
export const TEST_PROBE_TICKET_TTL = 4 * 60 * 60_000

/** How often the stack's health is read while it comes up. */
export const TEST_STACK_POLL_MS = 500

/** The worker's health path: `/healtz` on its own port. */
export const TEST_WORKER_HEALTH_PATH = `/${TARGET_HEALTH_ROUTE}`

/** The part name of the stack's one worker process. */
export const TEST_WORKER_PART = 'worker'

/** A stack id: `stack-` and twelve hex digits. */
export const TEST_STACK_ID_PATTERN = /^stack-[0-9a-f]{12}$/

/** The phases in which a stack holds the test ports. */
export const TEST_STACK_LIVE_PHASES: ReadonlySet<string> = new Set(['building', 'starting', 'ready'])

/**
 * The stack marker's name and value — viable-common's `TestEnv.Stack` (`VIABLE_TEST_STACK`) and `TEST_STACK_ON`
 * (`'1'`), spelled here so this package runs against a viable-common build that predates them.
 */
export const TEST_STACK_ENV = 'VIABLE_TEST_STACK'

/** {@link TEST_STACK_ENV}'s value on a stack's processes. */
export const TEST_STACK_ENV_ON = '1'

/** The secret a target's server seals its stored credentials with; the test stack sets its own (F4.0-192). */
export const TEST_STACK_SECRET_ENV = 'APP_SECRET'

/** The file beside the stacks holding their sealing secret (`TEST_STACK_SECRET_ENV`), one per tree. */
export const TEST_STACK_SECRET_FILE = 'app-secret'
