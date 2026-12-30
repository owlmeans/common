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

    const every = [...criterion.evidence ?? [], ...evidence]
    // A check in the browser nobody could make says nothing once the criterion's own browser test did it and passed: what stood
    // before that check stands again.
    const all = every.filter(item => !(item.method === 'exploration' && item.verdict === 'blocked'
      && every.some(test => test.method === 'e2e' && test.verdict === 'pass' && test.at > item.at)))
    const latest = latestOf(all)
    const passes = (method: VerifyMethod): boolean => latest.get(method)?.verdict === 'pass'
    // The server test written for a criterion no browser can show: while its method passes, a check that could not be made
    // in the browser says nothing against it, whichever of the two came later.
    const shown = all.some(item => item.proof === true && item.verdict === 'pass' && passes(item.method))
    const against = (item: CriterionEvidence): boolean => item.verdict !== 'pass'
      && !(shown && item.method === 'exploration' && item.verdict === 'blocked')
    // A check that could not be made proves nothing: like a failed one, it stands until a later one passes. It reads as what
    // was last seen before it, though: broken, or — where nobody saw that — not verified, never as a failure of its own.
    const standing = [...latest.values()].filter(against)
    const seen = latestOf(all.filter(item => item.verdict !== 'blocked'))
    const broken = standing.some(item => item.verdict === 'fail' || seen.get(item.method)?.verdict === 'fail')
    if (standing.length > 0) return waivedGap ? 'waived' : broken ? 'failing' : 'unverified'

    const required = [...new Set(criterion.verify)]
    // The agent saw it work in the running app: that proves a criterion of any method, with no test of its own.
    const proven = shown || passes('exploration')
      || (required.length > 0 ? required.every(passes) : [...latest.values()].some(item => item.verdict === 'pass'))
    if (proven) return 'passing'

    return waivedGap ? 'waived' : 'unverified'
  }

  return { compute }
}

export const criterionStatusHelper = createCriterionStatusHelper()
