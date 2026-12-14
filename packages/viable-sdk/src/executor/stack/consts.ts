import { TARGET_VERIFY_DIR } from '@owlmeans/viable-common'

/** What a refused or failed test-stack command's `error` starts with: `<code>: <reason>`. */
export enum TestStackError {
  /** Not a stack this executor brings up: an unknown AI mode, an app the tree does not serve, a unit level, a malformed ref. */
  Invalid = 'test-stack:invalid',
  /** No stack of that id is known in this directory (or the process that held it is gone). */
  Unknown = 'test-stack:unknown',
  /** A stack is already up in this directory — one at a time, because they share the test ports. */
  Busy = 'test-stack:busy',
  /** The tree failed the integrity gate, so nothing in it is spawned. */
  Refused = 'test-stack:refused',
  /** It cannot come up here: a proxied stack with no relay offered by the host. */
  Unavailable = 'test-stack:unavailable',
  /** It tried and did not come up: the build, a port, a process that exited, a health answer, the ready window. */
  Failed = 'test-stack:failed',
}

/**
 * The argv marker of a stack's processes: `--viable-test=<stackId>:<part>`, `<part>` an app's name or
 * `worker`. A port is reclaimed only from a process carrying both `dist/index.js` and this prefix.
 */
export const TEST_STACK_MARKER = '--viable-test='

/** Where a stack keeps its files: `.viable/stacks/<stackId>/`. */
export const TEST_STACK_DIR = `${TARGET_VERIFY_DIR}/stacks`

/** The files of one stack, inside its directory. */
export const TEST_STACK_FILES = Object.freeze({
  state: 'stack.json',
  /** The stack's `TMPDIR`: the probe ticket lives here. */
  tmp: 'tmp',
  /** Each app's browser bundle built for the stack's ports: `web/<app>/`. */
  web: 'web',
  /** The preview bundle, parked while the stack's own is built in its place: `preview-web/<app>/`. */
  parked: 'preview-web',
  /** One log per process: `<part>.log`. */
  logSuffix: '.log',
})

/** The name of the probe ticket inside the stack's `TMPDIR` — the template's `PROBE_TICKET_FILE`, stated once in viable-common. */
export { TEST_PROBE_TICKET_FILE } from '@owlmeans/viable-common'

/** How long a stack may take to answer ready once its processes are spawned. */
export const TEST_STACK_READY_WINDOW = 120_000

