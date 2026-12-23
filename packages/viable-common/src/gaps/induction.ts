import { acceptanceIdHelper } from '../acceptance/ids.js'
import { GAP_NOTE_MIN_LETTERS } from './consts.js'
import { DIGEST_JOIN, FLOW_SEPARATOR, FNV_OFFSET, FNV_PRIME } from './induction/consts.local.js'
import type { GapInductionHelper } from './induction/types.js'
import type { Gap } from './types.js'

export const createGapInductionHelper = (): GapInductionHelper => {
  const normal = (text: string | undefined): string => (text ?? '').normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()

  const digestOf: GapInductionHelper['digestOf'] = gap => {
    const text = [normal(gap.note), normal(gap.proposedFix)].join(DIGEST_JOIN)
    let hash = FNV_OFFSET
    for (let at = 0; at < text.length; at += 1) {
      hash ^= text.charCodeAt(at)
      hash = Math.imul(hash, FNV_PRIME) >>> 0
    }

    return hash.toString(16).padStart(8, '0')
  }

  const blank: GapInductionHelper['blank'] = gap =>
    (`${gap.note ?? ''} ${gap.proposedFix ?? ''}`.match(/\p{L}/gu)?.length ?? 0) < GAP_NOTE_MIN_LETTERS

  const idOf: GapInductionHelper['idOf'] = (gapId, flow) => flow != null && flow !== '' ? `${flow}${FLOW_SEPARATOR}${gapId}` : gapId

  const isOwnId: GapInductionHelper['isOwnId'] = (gapId, criterion) =>
    criterion.slice(criterion.lastIndexOf(FLOW_SEPARATOR) + 1) === gapId

  const own: GapInductionHelper['own'] = gap => gap.by === 'person' && (gap.criterion == null || isOwnId(gap.id, gap.criterion))

  const hinted: GapInductionHelper['hinted'] = gap => gap.induction?.hint != null && gap.induction.of === digestOf(gap)

  const retired: GapInductionHelper['retired'] = (acceptance, gaps) => {
    const held: Gap[] = Array.isArray(gaps?.gaps) ? gaps.gaps : []
    const needed = (id: string, source: string): boolean => {
      const gap = held.find(each => each.id === source)
      if (gap != null && (gap.status === 'open' || gap.status === 'fixed') && gap.induction?.criterion === id) return true

      return held.some(each => each.id !== source && each.status === 'open' && each.criterion === id)
    }
    const dropped: string[] = []
    const flows = (acceptance.flows ?? []).map(flow => ({
      ...flow,
      criteria: (flow.criteria ?? []).filter(criterion => {
        if (criterion.gap == null || needed(criterion.id, criterion.gap)) return true
        dropped.push(criterion.id)

        return false
      }),
    }))

    return dropped.length === 0 ? { document: acceptance, dropped } : { document: acceptanceIdHelper.carry(acceptance, { ...acceptance, flows }), dropped }
  }

  return { digestOf, blank, idOf, isOwnId, own, hinted, retired }
}

export const gapInductionHelper = createGapInductionHelper()
