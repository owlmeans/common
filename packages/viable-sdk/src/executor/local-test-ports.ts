import p from 'node:path'

import { integrityHelper } from './integrity.js'
import { LOCAL_TEST_TERMS } from './consts.local.js'
import { TEST_RUN_KEEP } from './consts.js'
import { makeExecutorLog } from './log.js'
import { testRunRegistry } from './test-registry.js'
import type { LocalTestHostDeps, TestHostPorts } from './types.js'

/**
 * The ports every local test command shares — what makes the core (`makeCheckJobSupervisor`, `makeTestStackSupervisor`)
 * the local executor's: the process-wide registry keyed by directory, the tree's integrity gate, the hosting process's
 * relay (`tests.relay` / `tests.release`), its log (the host's line callback, else `@owlmeans/log` on stderr) and its
 * words.
 */
export const makeLocalTestPorts = (dir: string, deps: LocalTestHostDeps): TestHostPorts => {
  const root = p.resolve(dir)
  const tests = deps.tests
  const log = makeExecutorLog(deps.log)
  const release = tests?.release

  return {
    registry: deps.registry ?? testRunRegistry,
    integrity: async what => await integrityHelper.integrityRefusal(root, what),
    relay: {
      offers: () => tests?.relay != null,
      take: async scope => await tests!.relay!(scope),
      ...(release != null ? { release: async (scope: string) => { await release(scope) } } : {}),
    },
    log,
    terms: LOCAL_TEST_TERMS,
    ...(deps.ports != null ? { portOffset: deps.ports } : {}),
    keep: TEST_RUN_KEEP,
  }
}
