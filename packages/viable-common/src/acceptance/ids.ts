import { ACCEPTANCE_CRITERION_ID_PATTERN, ACCEPTANCE_INDUCED_PREFIX } from './consts.js'
import { ACCEPTANCE_SLICE_FLOW_PATTERN } from './slices/consts.js'
import { CRITERION_PREFIX, FLOW_CRITERION_SEPARATOR, FLOW_PREFIX, REF_SEPARATOR } from './ids/consts.local.js'
import type { AcceptanceIdHelper } from './ids/types.js'
import type { IdMarks } from './ids/types.local.js'
import type { AcceptanceDocument, AcceptanceIssued } from './types.js'

export const createAcceptanceIdHelper = (): AcceptanceIdHelper => {
  const criterionId = new RegExp(ACCEPTANCE_CRITERION_ID_PATTERN)
  const flowId = new RegExp(ACCEPTANCE_SLICE_FLOW_PATTERN)

  /** A mark as stored: a whole, non-negative, safe number; anything else counts as none. */
  const markOf = (value: unknown): number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0

  /** The number of `<prefix><n>`, or 0 when it is too large to count on. */
  const numberOf = (id: string, prefix: string): number => markOf(Number(id.slice(id.lastIndexOf(prefix) + 1)))

  const raise = (marks: IdMarks, flow: string | null, value: number): void => {
    if (flow == null) marks.criteria = Math.max(marks.criteria, value)
    else marks.flowCriteria.set(flow, Math.max(marks.flowCriteria.get(flow) ?? 0, value))
  }

  /** One string the document holds: an id, or a ref ending on one, raises the marks of its kind. */
  const note = (marks: IdMarks, text: string): void => {
    const id = text.slice(text.lastIndexOf(REF_SEPARATOR) + 1)
    if (flowId.test(id)) marks.flows = Math.max(marks.flows, numberOf(id, FLOW_PREFIX))
    if (!criterionId.test(id)) return
    const at = id.lastIndexOf(FLOW_CRITERION_SEPARATOR)
    // An induced criterion carries its gap's id (`G3`, `F2.G3`): it gives no `C<n>`, so it raises no mark.
    if (id.slice(at + 1).startsWith(ACCEPTANCE_INDUCED_PREFIX)) return
    const flow = at < 0 ? null : id.slice(0, at)
    if (flow != null && flowId.test(flow)) marks.flows = Math.max(marks.flows, numberOf(flow, FLOW_PREFIX))
    raise(marks, flow, numberOf(id, CRITERION_PREFIX))
  }

  const walk = (marks: IdMarks, value: unknown): void => {
    if (typeof value === 'string') note(marks, value)
    else if (Array.isArray(value)) value.forEach(entry => walk(marks, entry))
    else if (value != null && typeof value === 'object') Object.values(value).forEach(entry => walk(marks, entry))
  }

  const marksOf = (document: AcceptanceDocument | null | undefined, taken: readonly string[] = []): IdMarks => {
    const marks: IdMarks = { flows: 0, criteria: 0, flowCriteria: new Map() }
    const { issued, ...rest } = document ?? {}
    if (issued != null && typeof issued === 'object') {
      marks.flows = markOf(issued.flows)
      marks.criteria = markOf(issued.criteria)
      for (const [flow, value] of Object.entries(issued.flowCriteria ?? {})) raise(marks, flow, markOf(value))
    }
    walk(marks, rest)
    taken.forEach(id => note(marks, id))

    return marks
  }

  const issuedFrom = (marks: IdMarks): AcceptanceIssued => {
    const flowCriteria = Object.fromEntries([...marks.flowCriteria.entries()].filter(([, value]) => value > 0)
      .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0))

    return {
      ...marks.flows > 0 ? { flows: marks.flows } : {},
      ...marks.criteria > 0 ? { criteria: marks.criteria } : {},
      ...Object.keys(flowCriteria).length > 0 ? { flowCriteria } : {},
    }
  }

  const criterionAfter = (marks: IdMarks, flow?: string): string => flow == null || flow === ''
    ? `${CRITERION_PREFIX}${marks.criteria + 1}`
    : `${flow}${FLOW_CRITERION_SEPARATOR}${CRITERION_PREFIX}${(marks.flowCriteria.get(flow) ?? 0) + 1}`

  const issuedOf: AcceptanceIdHelper['issuedOf'] = (document, taken) => issuedFrom(marksOf(document, taken))

  const nextCriterionId: AcceptanceIdHelper['nextCriterionId'] = (document, flow, taken) =>
    criterionAfter(marksOf(document, taken), flow)

  const nextFlowId: AcceptanceIdHelper['nextFlowId'] = (document, taken) =>
    `${FLOW_PREFIX}${marksOf(document, taken).flows + 1}`

  const mintCriterionId: AcceptanceIdHelper['mintCriterionId'] = (document, flow, taken) => {
    const marks = marksOf(document, taken)
    const id = criterionAfter(marks, flow)
    note(marks, id)

    return { id, document: { ...document, issued: issuedFrom(marks) } }
  }

  const mintFlowId: AcceptanceIdHelper['mintFlowId'] = (document, taken) => {
    const marks = marksOf(document, taken)
    const id = `${FLOW_PREFIX}${marks.flows + 1}`
    note(marks, id)

    return { id, document: { ...document, issued: issuedFrom(marks) } }
  }

  const carry: AcceptanceIdHelper['carry'] = (previous, next) => {
    const marks = marksOf(next)
    const before = marksOf(previous)
    marks.flows = Math.max(marks.flows, before.flows)
    marks.criteria = Math.max(marks.criteria, before.criteria)
    for (const [flow, value] of before.flowCriteria) raise(marks, flow, value)

    return { ...next, issued: issuedFrom(marks) }
  }

  return { issuedOf, nextCriterionId, nextFlowId, mintCriterionId, mintFlowId, carry }
}

export const acceptanceIdHelper = createAcceptanceIdHelper()
