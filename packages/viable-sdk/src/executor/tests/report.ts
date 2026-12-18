import p from 'node:path'

import { createTestReportHelper } from '@owlmeans/viable-common'

import type { CheckReportHelper } from './types.js'

/**
 * viable-common's one reading of a finished run (`testReportHelper`, C3/C4), with this machine's paths:
 * an artifact's path resolves through Node's `path`, exactly as it always did here.
 */
export const createCheckReportHelper = (): CheckReportHelper => createTestReportHelper({
  relativeTo: (root, file) => {
    const base = p.resolve(root)
    const resolved = p.resolve(base, file)

    return resolved.startsWith(`${base}${p.sep}`) ? p.relative(base, resolved) : null
  },
})

export const checkReportHelper = createCheckReportHelper()
