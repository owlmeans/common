import p from 'node:path'

import { TestLevel } from '@owlmeans/viable-common'

import { makeTargetEnvHelper } from './env.js'
import { makeLayoutHelper } from './layout.js'
import { makeLocalTestPorts } from './local-test-ports.js'
import { makeCheckJobSupervisor } from './tests.js'
import type { CheckJobDeps, CheckJobHelper } from './tests/types.js'

/**
 * The check jobs of a target on this machine: the shared core (`makeCheckJobSupervisor`) on the local executor's
 * ports — the tree's own database and queue store from its `.env`, the hosting process's preload, identities and
 * Chromium flags.
 */
export const makeCheckJobHelper = (dir: string, deps: CheckJobDeps): CheckJobHelper => {
  const root = p.resolve(dir)
  const layout = makeLayoutHelper(root)
  const targetEnv = makeTargetEnvHelper(root, { ports: deps.ports })
  const tests = deps.tests
  const preload = tests?.preload

  return makeCheckJobSupervisor(root, {
    ...makeLocalTestPorts(root, deps),
    apps: () => layout.apps().map(app => app.name),
    stacks: deps.stack,
    // The tree's own database and broker; a unit job runs with neither.
    jobEnv: async level => {
      if (level === TestLevel.Unit) return {}
      const backend = await targetEnv.backendEnv()

      return {
        ...(backend.DATABASE_URL != null && backend.DATABASE_URL !== '' ? { DATABASE_URL: backend.DATABASE_URL } : {}),
        ...(backend.VALKEY_URL != null && backend.VALKEY_URL !== '' ? { VALKEY_URL: backend.VALKEY_URL } : {}),
      }
    },
    ...(preload != null ? { preload: async ({ level }) => preload(level) } : {}),
    ...(tests?.identities != null ? { identities: tests.identities } : {}),
    ...(tests?.chromiumArgs != null ? { chromiumArgs: tests.chromiumArgs } : {}),
  })
}
