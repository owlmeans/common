import { GAP_FAILING_KINDS } from '../gaps/consts.js'
import type { CriterionStatusHelper } from './status/types.js'
import type { CriterionEvidence, VerifyMethod } from './types.js'

export const createCriterionStatusHelper = (): CriterionStatusHelper => {
  const keyOf = (item: CriterionEvidence): string =>
    [item.method, item.verdict, item.ref, item.runId, item.at].join('\u0000')

  /** The latest evidence per method — by `at`, a tie going to the later entry. */
  const latestOf = (items: readonly CriterionEvidence[]): Map<VerifyMethod, CriterionEvidence> => {
    const seen = new Set<string>()
    const latest = new Map<VerifyMethod, CriterionEvidence>()
    for (const item of items) {
      const key = keyOf(item)
      if (seen.has(key)) continue
      seen.add(key)
      const held = latest.get(item.method)
      if (held == null || item.at >= held.at) latest.set(item.method, item)
    }

    return latest
  }

  const compute: CriterionStatusHelper['compute'] = (criterion, evidence, gaps) => {
    if (criterion.status === 'waived') return 'waived'

    const named = gaps.filter(gap => gap.criterion === criterion.id)
    const open = named.filter(gap => gap.status === 'open')
    if (open.some(gap => !GAP_FAILING_KINDS.includes(gap.kind))) return 'blocked'
    if (open.length > 0) return 'failing'
    const waivedGap = named.some(gap => gap.status === 'waived')

    const latest = latestOf([...criterion.evidence ?? [], ...evidence])
    if ([...latest.values()].some(item => item.verdict === 'fail')) return waivedGap ? 'waived' : 'failing'

    const required = [...new Set(criterion.verify)]
    const proven = required.length > 0
      ? required.every(method => latest.get(method)?.verdict === 'pass')
      : [...latest.values()].some(item => item.verdict === 'pass')
    if (proven) return 'passing'

    return waivedGap ? 'waived' : 'unverified'
  }

  return { compute }
}

export const criterionStatusHelper = createCriterionStatusHelper()
