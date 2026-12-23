import { GAP_ID_PATTERN, GAP_ID_PREFIX, GAP_REMOVABLE_STATUSES } from './consts.js'
import type { GapIdHelper } from './ids/types.js'

export const createGapIdHelper = (): GapIdHelper => {
  const pattern = new RegExp(GAP_ID_PATTERN)

  /** A whole, positive, safe number; anything else counts as none. */
  const markOf = (value: unknown): number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0

  const numberOf: GapIdHelper['numberOf'] = id => pattern.test(id) ? markOf(Number(id.slice(GAP_ID_PREFIX.length))) : 0

  const issuedOf: GapIdHelper['issuedOf'] = (document, taken = []) => {
    const gaps = Array.isArray(document?.gaps) ? document.gaps : []

    return [...gaps.map(gap => gap.id), ...taken].reduce((highest, id) => Math.max(highest, numberOf(id)), markOf(document?.issued))
  }

  const nextId: GapIdHelper['nextId'] = (document, taken) => `${GAP_ID_PREFIX}${issuedOf(document, taken) + 1}`

  const carry: GapIdHelper['carry'] = (previous, next) => {
    const highest = Math.max(issuedOf(previous), issuedOf(next))
    const { issued: _, ...document } = next

    return highest > issuedOf(document) ? { ...document, issued: highest } : document
  }

  const removable: GapIdHelper['removable'] = gap => GAP_REMOVABLE_STATUSES.includes(gap.status)

  const withoutFixed: GapIdHelper['withoutFixed'] = (document, ids) => carry(document, {
    ...document, gaps: document.gaps.filter(gap => !removable(gap) || (ids != null && !ids.includes(gap.id))),
  })

  return { numberOf, issuedOf, nextId, carry, removable, withoutFixed }
}

export const gapIdHelper = createGapIdHelper()
