import { ACCEPTANCE_CROSS_FLOW, CRITERION_MET_STATUSES } from '../acceptance/consts.js'
import { ACCEPTANCE_SLICE_FLOW_PATTERN } from '../acceptance/slices/consts.js'
import { criterionStatusHelper } from '../acceptance/status.js'
import type { AcceptanceFlow, CriterionEvidence } from '../acceptance/types.js'
import { CRITERIA_REF_SEPARATOR } from '../testing/consts.js'
import { REQUIREMENTS_REVIEW_THRESHOLD, RequirementKind } from './consts.js'
import { REQUIREMENT_LEDGER_VERSION } from './ledger/consts.js'
import { requirementsHelper } from './requirements.js'
import type {
  LedgerCardSource, LedgerCriterion, LedgerGateIssue, LedgerHelper, LedgerPlacement, LedgerRow, LedgerRowStatus,
  RequirementDecision,
} from './ledger/types.js'
import type { StatedRequirement } from './types.js'

export const createLedgerHelper = (): LedgerHelper => {
  const platformKinds: readonly string[] = [RequirementKind.Platform, RequirementKind.Unsupported]
  const gatedKinds: readonly string[] = [RequirementKind.UserStory, RequirementKind.Rule]

  /** `<card>/<id>` — the ref a test tag cites; built without validation, so an odd code never throws here. */
  const refOf = (card: string, id: string): string => `${card}${CRITERIA_REF_SEPARATOR}${id}`

  const rowKey = (id: string, card?: string): string => card == null ? id : `${card}\u0000${id}`

  /**
   * The decision that counts per id: the last one recorded, except that a person's decision is never
   * replaced by a later analyst's proposal (a later decision of the person still replaces it).
   */
  const decisionsOf = (decisions: readonly RequirementDecision[] | undefined): Map<string, RequirementDecision> => {
    const found = new Map<string, RequirementDecision>()
    for (const decision of decisions ?? []) {
      if (found.get(decision.id)?.by === 'person' && decision.by !== 'person') continue
      found.set(decision.id, decision)
    }

    return found
  }

  const mergeDecisions: LedgerHelper['mergeDecisions'] = (...lists) =>
    [...decisionsOf(lists.flatMap(list => list ?? [])).values()]
      .map(decision => ({ ...decision }))
      .sort((left, right) => requirementsHelper.compareIds(left.id, right.id))

  const counts = (decision: RequirementDecision | undefined): decision is RequirementDecision =>
    decision != null && decision.by === 'person'

  const decidedAway = (row: LedgerRow): boolean => counts(row.decision) && (row.decision.kind === 'withdrawn' || row.decision.reason.trim() !== '')

  const isPlatform = (row: LedgerRow): boolean => platformKinds.includes(row.kind)

  const sliceFlow = new RegExp(ACCEPTANCE_SLICE_FLOW_PATTERN)

  /** Where a monolithic spec's flow places what it carries: a flow, the cross-flow rules, or an app's sub-spec. */
  const placementOf = (card: string, flow: AcceptanceFlow): LedgerPlacement => {
    if (flow.id === ACCEPTANCE_CROSS_FLOW) return { kind: 'rule', ref: flow.id, card }
    if (sliceFlow.test(flow.id)) return { kind: 'flow', ref: flow.id, card }

    return { kind: 'sub-spec', ref: flow.id, card }
  }

  /** What the last test report says, as evidence the status reads. */
  const reportEvidence = (source: LedgerCardSource, criterion: string): CriterionEvidence[] =>
    (source.report?.methods ?? []).flatMap(method => method.criteria
      .filter(result => result.criterion === criterion && result.status !== 'skipped')
      .map(result => ({
        kind: 'test' as const,
        ref: result.tests[0] ?? method.reportRef ?? method.runId,
        runId: method.runId,
        method: method.method,
        verdict: result.status === 'passed' ? 'pass' as const : 'fail' as const,
        at: method.at,
      })))

  const derive: LedgerHelper['derive'] = source => {
    const rows = new Map<string, LedgerRow>()
    const addRow = (item: StatedRequirement, decision: RequirementDecision | undefined, card?: string): void => {
      const key = rowKey(item.id, card)
      if (rows.has(key)) return
      const row: LedgerRow = {
        requirement: item.id, kind: item.kind, placements: [], criteria: [], design: false, tests: [], gaps: [], status: 'open',
      }
      if (card != null) row.card = card
      if (decision != null) row.decision = decision
      rows.set(key, row)
    }
    const projectDecisions = decisionsOf(source.requirements.decisions)
    for (const item of source.requirements.items) addRow(item, projectDecisions.get(item.id))
    for (const card of source.cards) {
      const own = decisionsOf(card.requirements?.decisions)
      for (const item of card.requirements?.items ?? []) {
        if (!rows.has(rowKey(item.id))) addRow(item, own.get(item.id), card.card)
      }
    }

    const rowOf = (id: string, card?: string): LedgerRow | undefined =>
      (card != null ? rows.get(rowKey(id, card)) : undefined) ?? rows.get(rowKey(id))
    const place = (row: LedgerRow | undefined, placement: LedgerPlacement): void => {
      if (row == null) return
      if (row.placements.some(held => held.kind === placement.kind && held.ref === placement.ref && held.card === placement.card)) return
      row.placements.push(placement)
    }

    for (const item of source.requirements.items) {
      const row = rowOf(item.id)
      for (const code of item.stories ?? []) place(row, { kind: 'story', ref: code, card: code })
    }
    for (const row of rows.values()) {
      if (isPlatform(row)) place(row, { kind: 'platform', ref: row.requirement })
    }

    const criteria: LedgerCriterion[] = []
    for (const card of source.cards) {
      const story: LedgerPlacement = { kind: 'story', ref: card.card, card: card.card }
      if (card.monolith !== true) {
        for (const item of card.requirements?.items ?? []) place(rowOf(item.id, card.card), story)
      }
      const cited = new Set([
        ...(card.flow?.flows ?? []).flatMap(flow => flow.steps.flatMap(step => step.criteria)),
        ...card.designRefs ?? [],
      ])
      for (const flow of card.acceptance?.flows ?? []) {
        const placement = card.monolith === true ? placementOf(card.card, flow) : story
        for (const id of [...flow.requirements, ...flow.criteria.flatMap(item => item.requirements)]) {
          place(rowOf(id, card.card), placement)
        }
        for (const criterion of flow.criteria) {
          const gaps = (card.gaps ?? []).filter(gap => gap.criterion === criterion.id && gap.status === 'open')
          criteria.push({
            ref: refOf(card.card, criterion.id),
            card: card.card,
            id: criterion.id,
            requirements: [...criterion.requirements],
            design: cited.has(criterion.id),
            tests: [...new Set((card.report?.methods ?? []).flatMap(method => method.criteria
              .filter(result => result.criterion === criterion.id).flatMap(result => result.tests)))],
            gaps: gaps.map(gap => gap.id),
            status: criterionStatusHelper.compute(criterion, reportEvidence(card, criterion.id), card.gaps ?? []),
          })
        }
      }
    }
    for (const input of source.placements ?? []) {
      const { requirement, owner, ...placement } = input
      place(rowOf(requirement, owner), placement)
    }

    for (const row of rows.values()) {
      const mine = criteria.filter(item => item.requirements.includes(row.requirement)
        && rowOf(row.requirement, item.card) === row)
      row.criteria = mine.map(item => item.ref)
      row.design = mine.length > 0 && mine.every(item => item.design)
      row.tests = [...new Set(mine.flatMap(item => item.tests))]
      const gapRefs = new Set(mine.flatMap(item => item.gaps.map(gap => refOf(item.card, gap))))
      for (const card of source.cards) {
        for (const gap of card.gaps ?? []) {
          if (gap.status === 'open' && gap.requirement === row.requirement && rowOf(gap.requirement, card.card) === row) {
            gapRefs.add(refOf(card.card, gap.id))
          }
        }
      }
      row.gaps = [...gapRefs]
      row.status = statusOf(row, mine)
    }

    return { version: REQUIREMENT_LEDGER_VERSION, rows: [...rows.values()], criteria }
  }

  const statusOf = (row: LedgerRow, mine: LedgerCriterion[]): LedgerRowStatus => {
    if (counts(row.decision)) {
      if (row.decision.kind === 'withdrawn') return 'withdrawn'
      if (row.decision.reason.trim() !== '') return row.decision.kind
    }
    // An open gap keeps a requirement from reading verified: one on a criterion of it, or one naming the
    // requirement alone (it blocks no criterion, so every criterion may pass beside it).
    if (row.gaps.length > 0) return 'gap'
    if (mine.length > 0) {
      if (mine.every(item => CRITERION_MET_STATUSES.includes(item.status))) return 'verified'

      return row.design ? 'designed' : 'specified'
    }

    return row.placements.length > 0 ? 'placed' : 'open'
  }

  const onCard = (placement: LedgerPlacement, card?: string): boolean =>
    placement.card != null && (card == null || placement.card === card)

  const approval: LedgerHelper['approval'] = ledger => {
    const open: LedgerGateIssue[] = ledger.rows
      .filter(row => gatedKinds.includes(row.kind) && !decidedAway(row)
        && !row.placements.some(placement => placement.kind !== 'platform'))
      .map(row => row.card == null
        ? { problem: 'unplaced' as const, requirement: row.requirement }
        : { problem: 'unplaced' as const, requirement: row.requirement, card: row.card })

    const asked = ledger.rows.filter(row => gatedKinds.includes(row.kind) && !decidedAway(row)).length

    return { gate: 'G1', ok: open.length === 0, open, ...(asked >= REQUIREMENTS_REVIEW_THRESHOLD ? { advice: ['split-project'] } : {}) }
  }

  const design: LedgerHelper['design'] = (ledger, card) => {
    const open: LedgerGateIssue[] = []
    for (const item of ledger.criteria) {
      if ((card == null || item.card === card) && !item.design) {
        open.push({ problem: 'no-design', criterion: item.ref, card: item.card })
      }
    }
    for (const row of ledger.rows) {
      if (isPlatform(row) || decidedAway(row)) continue
      const cards = new Set(row.placements.filter(placement => onCard(placement, card)).map(placement => placement.card as string))
      for (const code of cards) {
        const named = ledger.criteria.some(item => item.card === code && row.criteria.includes(item.ref))
        if (!named) open.push({ problem: 'no-criterion', requirement: row.requirement, card: code })
      }
    }

    return { gate: 'G2', ok: open.length === 0, open }
  }

  const completion: LedgerHelper['completion'] = (ledger, card) => {
    const open: LedgerGateIssue[] = ledger.criteria
      .filter(item => (card == null || item.card === card) && !CRITERION_MET_STATUSES.includes(item.status) && item.gaps.length === 0)
      .map(item => ({ problem: 'unmet' as const, criterion: item.ref, card: item.card }))

    return { gate: 'G3', ok: open.length === 0, open }
  }

  const summary: LedgerHelper['summary'] = ledger => {
    const result = { stated: ledger.rows.length, delivered: 0, inProgress: 0, open: 0, gaps: 0, notPlanned: 0, waived: 0, withdrawn: 0, platform: 0 }
    for (const row of ledger.rows) {
      if (row.status === 'withdrawn') result.withdrawn++
      else if (row.status === 'not-planned') result.notPlanned++
      else if (row.status === 'waived') result.waived++
      else if (isPlatform(row)) result.platform++
      else if (row.status === 'verified') result.delivered++
      else if (row.status === 'gap') result.gaps++
      else if (row.status === 'open') result.open++
      else result.inProgress++
    }

    return result
  }

  return { derive, approval, design, completion, summary, mergeDecisions }
}

export const ledgerHelper = createLedgerHelper()
