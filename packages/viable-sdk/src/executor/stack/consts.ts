/** The test-stack protocol both executors speak — the refusal codes, the argv marker, the stacks' directory — stated once in viable-common. */
export { TEST_STACK_DIR, TEST_STACK_MARKER, TestStackError } from '@owlmeans/viable-common'

/** The files of one stack, inside its directory. */
export const TEST_STACK_FILES = Object.freeze({
  state: 'stack.json',
  /** The stack's `TMPDIR`: the probe ticket and the sign-in's identities live here. */
  tmp: 'tmp',
  /** Each app's browser bundle built for the stack's ports: `web/<app>/`. */
  web: 'web',
  /** One log per process: `<part>.log`. */
  logSuffix: '.log',
})

/** The name of the probe ticket inside the stack's `TMPDIR` — the template's `PROBE_TICKET_FILE`, stated once in viable-common. */
export { TEST_PROBE_TICKET_FILE } from '@owlmeans/viable-common'

/** How long a stack may take to answer ready once its processes are spawned. */
export const TEST_STACK_READY_WINDOW = 120_000

/**
 * How long a stack lives past its last use — a status read, a job on it —, whatever happens to the run that holds it (an
 * agent redeployed mid-run never takes it down): its probe ticket admits nothing past this age either. Taken down and
 * failed at it. A run that goes on using its stack keeps it, however long it takes.
 */
export const TEST_STACK_MAX_AGE = 4 * 60 * 60_000
