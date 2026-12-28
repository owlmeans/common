import fsp from 'node:fs/promises'
import p from 'node:path'

import { CHECK_JOB_BOUND, CHECK_JOB_TEST_CASE, CHECK_JOB_TEST_FILE, CHECK_JOB_TIMER_MAX } from './consts.local.js'
import type { CheckJobBoundHelper } from './types.js'

export const createCheckJobBoundHelper = (): CheckJobBoundHelper => {
  const testsOf: CheckJobBoundHelper['testsOf'] = async (root, scope, files) => {
    const listed = files.length > 0 ? files : (await fsp.readdir(p.join(root, scope), { recursive: true }).catch(() => [] as string[]))
      .filter(file => CHECK_JOB_TEST_FILE.test(file)).map(file => p.join(scope, file))
    const counts = await Promise.all(listed.map(async file =>
      (await fsp.readFile(p.join(root, file), 'utf8').catch(() => '')).match(CHECK_JOB_TEST_CASE)?.length ?? 0))

    return counts.reduce((sum, count) => sum + count, 0)
  }

  const boundOf: CheckJobBoundHelper['boundOf'] = items =>
    Math.min(CHECK_JOB_TIMER_MAX, CHECK_JOB_BOUND.base + CHECK_JOB_BOUND.item * Math.max(1, items))

  return { testsOf, boundOf }
}

export const checkJobBoundHelper = createCheckJobBoundHelper()
