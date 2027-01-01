import { randomBytes } from 'node:crypto'
import fsp from 'node:fs/promises'
import p from 'node:path'

import fse from 'fs-extra'
import { MAIN_APP, slotDatabaseHelper, type SlotAppClaim } from '@owlmeans/viable-common'

import { createLocalServer } from '../run/serve.js'
import { makeTargetEnvHelper } from './env.js'
import { makeLayoutHelper } from './layout.js'
import { makeLocalTestPorts } from './local-test-ports.js'
import { spawnHelper } from './spawn.js'
import { makeTestStackSupervisor } from './stack.js'
import { TEST_STACK_DIR } from './stack/consts.js'
import {
  TEST_STACK_DROP_SCHEMA_ENV, TEST_STACK_DROP_SCRIPT, TEST_STACK_DROP_TIMEOUT, TEST_STACK_PARKED_SUFFIX, TEST_STACK_SECRET_ENV,
  TEST_STACK_SECRET_FILE,
} from './stack/consts.local.js'
import type { TestStackDeps, TestStackHelper } from './stack/types.js'

/**
 * The hermetic test stack of a target on this machine: the shared core (`makeTestStackSupervisor`) on the local
 * executor's ports.
 *
 * It reuses what the preview already trusts — the Build job, the target's own `dist/index.js`, the local web server —
 * on the tree's own `.env` (its database and queue store, under a key prefix of the run's: `<run>:<level>:`), with a
 * sealing secret of the stacks' own. Each app's browser bundle is built in place of the preview's, moved into the
 * stack's folder, and the preview's put back untouched.
 */
export const makeTestStackHelper = (dir: string, deps: TestStackDeps): TestStackHelper => {
  const root = p.resolve(dir)
  const layout = makeLayoutHelper(root)
  const targetEnv = makeTargetEnvHelper(root, { ports: deps.ports })
  const scopeOf = (app: SlotAppClaim): string | undefined => app.name === MAIN_APP ? undefined : app.name

  /**
   * The stacks' own sealing secret — one per tree, kept beside the stacks (`.viable/stacks/app-secret`, mode 600) so
   * credentials a stack sealed into the level's schema stay readable by the next stack (F4.0-192, F4.0-195). Never the
   * tree's `.env` value: the stacks are scratch.
   */
  const stackSecret = async (): Promise<string> => {
    const file = p.join(root, TEST_STACK_DIR, TEST_STACK_SECRET_FILE)
    const kept = await fsp.readFile(file, 'utf8').then(value => value.trim(), () => '')
    if (kept !== '') return kept
    await fsp.mkdir(p.dirname(file), { recursive: true })
    await fsp.writeFile(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' }).catch(() => undefined)

    return (await fsp.readFile(file, 'utf8')).trim()
  }

  return makeTestStackSupervisor(root, {
    ...makeLocalTestPorts(root, deps),
    apps: () => layout.apps(),
    buildServer: async () => await deps.shell.build(),
    // The bundle is built where the preview's lives (its `dist/`), so the preview's is parked meanwhile and put back.
    buildWeb: async (app, env, into) => {
      const dist = p.join(layout.webPath(scopeOf(app)), 'dist')
      const parked = `${into}${TEST_STACK_PARKED_SUFFIX}`
      await fse.remove(parked)
      await fse.remove(into)
      const hadPreview = await fse.pathExists(dist)
      if (hadPreview) await fse.move(dist, parked)
      try {
        const error = await deps.shell.buildWeb(scopeOf(app), env)
        if (error != null) return error
        if (!await fse.pathExists(dist)) return 'it left no dist/'
        await fse.move(dist, into)

        return null
      } finally {
        await fse.remove(dist)
        if (hadPreview) await fse.move(parked, dist)
      }
    },
    apiDir: app => layout.apiPath(scopeOf(app)),
    workerDir: () => layout.hasWorker() ? layout.workerPath() : null,
    // The stacks' own sealing secret: a tree's `.env` may hold none, and server-bot refuses to save a connection
    // without one (4.3-22-A-r10).
    apiEnv: async app => ({ ...await targetEnv.backendEnv(app), [TEST_STACK_SECRET_ENV]: await stackSecret() }),
    workerEnv: async () => ({ ...await targetEnv.backendEnv(), [TEST_STACK_SECRET_ENV]: await stackSecret() }),
    // The tree's own queue store, under the run's key prefix: its queues and cached records stay the stack's.
    valkeyEnv: stack => ({ VALKEY_PREFIX: `${deps.tests?.runId ?? stack.stackId}:${stack.level}:` }),
    // The application made the schema under this very login, and nothing but a stack writes in it. The jobs of an earlier
    // stack lie under a prefix of their own, so there is none to take out.
    resetData: async (_stack, schema) => {
      if (!slotDatabaseHelper.isTest(schema)) throw new SyntaxError(`${schema} is not the schema of a test stack`)
      const { DATABASE_URL = '' } = await targetEnv.backendEnv()
      const error = await spawnHelper.withDeadline('Emptying the data of a test stack', TEST_STACK_DROP_TIMEOUT, async () =>
        await spawnHelper.runCommand(`bun -e '${TEST_STACK_DROP_SCRIPT}'`, {
          cwd: layout.apiPath(), env: { DATABASE_URL, [TEST_STACK_DROP_SCHEMA_ENV]: schema },
        }))
      if (error != null) throw new Error(error)
    },
    server: async () => createLocalServer,
    ...(deps.tests?.readyWindowMs != null ? { readyWindowMs: deps.tests.readyWindowMs } : {}),
  })
}
