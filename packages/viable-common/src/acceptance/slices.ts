import { ACCEPTANCE_CROSS_FLOW } from './consts.js'
import { AcceptanceSlicesInvalid } from './errors.js'
import { ACCEPTANCE_SLICE_FLOW_PATTERN } from './slices/consts.js'
import type { AcceptanceHelper, AcceptanceSlice, AcceptanceSliceIssue } from './slices/types.js'
import type { AcceptanceDocument, AcceptanceFlow } from './types.js'

export const createAcceptanceHelper = (): AcceptanceHelper => {
  const sliceFlow = new RegExp(ACCEPTANCE_SLICE_FLOW_PATTERN)

  const entityKey = (name: string): string => name.trim().toLowerCase()

  const numberOf = (id: string): number => Number(id.slice(1))

  /** Build-order key: main-flow step (none last), then the flow number, then the id. */
  const compare = (left: AcceptanceFlow, right: AcceptanceFlow): number => {
    const step = (left.step ?? Number.POSITIVE_INFINITY) - (right.step ?? Number.POSITIVE_INFINITY)
    if (step !== 0 && !Number.isNaN(step)) return step
    const number = numberOf(left.id) - numberOf(right.id)
    if (number !== 0) return number

    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
  }

  interface Graph {
    flows: AcceptanceFlow[]
    byId: Map<string, AcceptanceFlow>
    /** flow id → the flows it waits for, in build-order key order, each once. */
    before: Map<string, string[]>
    dangling: AcceptanceSliceIssue[]
  }

  /** A creator-before-reader edge, before it is known to close no circle. */
  interface InferredEdge {
    reader: AcceptanceFlow
    creator: AcceptanceFlow
  }

  /** Whether `to` is reached from `from` by following the waits recorded so far. */
  const reaches = (waits: Map<string, Set<string>>, from: string, to: string): boolean => {
    const seen = new Set<string>()
    const queue = [from]
    while (queue.length > 0) {
      const id = queue.pop()!
      if (id === to) return true
      if (seen.has(id)) continue
      seen.add(id)
      for (const next of waits.get(id) ?? []) queue.push(next)
    }

    return false
  }

  /**
   * The slice flows (first of an id wins) and their edges: every explicit `dependsOn` (hard — a circle of
   * them is a `cycle`), then creator-before-reader (soft — an inferred edge is added only when it closes no
   * circle). Inferred edges that agree with the build-order key (the creator's key comes first) are tried
   * before those against it, each group by the creator's key, then the reader's.
   */
  const graphOf = (doc: AcceptanceDocument): Graph => {
    const byId = new Map<string, AcceptanceFlow>()
    for (const flow of doc.flows) {
      if (sliceFlow.test(flow.id) && !byId.has(flow.id)) byId.set(flow.id, flow)
    }
    const flows = [...byId.values()].sort(compare)

    const creators = new Map<string, string[]>()
    for (const flow of flows) {
      for (const name of new Set((flow.creates ?? []).map(entityKey))) {
        if (name === '') continue
        creators.set(name, [...creators.get(name) ?? [], flow.id])
      }
    }

    const waits = new Map<string, Set<string>>()
    const dangling: AcceptanceSliceIssue[] = []
    const inferred: InferredEdge[] = []
    for (const flow of flows) {
      const own = new Set<string>()
      for (const id of flow.dependsOn ?? []) {
        if (byId.has(id)) own.add(id)
        else if (!dangling.some(issue => issue.flows[0] === flow.id && issue.missing === id)) {
          dangling.push({ kind: 'dangling', flows: [flow.id], missing: id })
        }
      }
      waits.set(flow.id, own)
      const created = new Set((flow.creates ?? []).map(entityKey))
      for (const name of new Set((flow.reads ?? []).map(entityKey))) {
        if (name === '' || created.has(name)) continue
        for (const creator of creators.get(name) ?? []) {
          if (creator !== flow.id) inferred.push({ reader: flow, creator: byId.get(creator)! })
        }
      }
    }

    const forward = (edge: InferredEdge): number => compare(edge.creator, edge.reader) < 0 ? 0 : 1
    inferred.sort((left, right) => forward(left) - forward(right) || compare(left.creator, right.creator) || compare(left.reader, right.reader))
    for (const { reader, creator } of inferred) {
      const own = waits.get(reader.id)!
      if (own.has(creator.id) || reaches(waits, creator.id, reader.id)) continue
      own.add(creator.id)
    }

    const before = new Map<string, string[]>()
    for (const flow of flows) {
      before.set(flow.id, [...waits.get(flow.id)!].sort((left, right) => compare(byId.get(left)!, byId.get(right)!)))
    }

    return { flows, byId, before, dangling }
  }

  /** Every circle: the strongly connected groups with more than one flow, or a flow waiting for itself. */
  const cyclesOf = (graph: Graph): AcceptanceSliceIssue[] => {
    const index = new Map<string, number>()
    const low = new Map<string, number>()
    const stack: string[] = []
    const onStack = new Set<string>()
    const groups: string[][] = []
    let counter = 0

    const visit = (id: string): void => {
      index.set(id, counter)
      low.set(id, counter)
      counter++
      stack.push(id)
      onStack.add(id)
      for (const next of graph.before.get(id) ?? []) {
        if (!index.has(next)) {
          visit(next)
          low.set(id, Math.min(low.get(id)!, low.get(next)!))
        } else if (onStack.has(next)) {
          low.set(id, Math.min(low.get(id)!, index.get(next)!))
        }
      }
      if (low.get(id) === index.get(id)) {
        const group: string[] = []
        let member: string
        do {
          member = stack.pop()!
          onStack.delete(member)
          group.push(member)
        } while (member !== id)
        if (group.length > 1 || (graph.before.get(id) ?? []).includes(id)) groups.push(group)
      }
    }
    for (const flow of graph.flows) {
      if (!index.has(flow.id)) visit(flow.id)
    }

    const ordered = (ids: string[]): string[] => [...ids].sort((left, right) => compare(graph.byId.get(left)!, graph.byId.get(right)!))

    return groups
      .map(ordered)
      .sort((left, right) => compare(graph.byId.get(left[0])!, graph.byId.get(right[0])!))
      .map(flows => ({ kind: 'cycle' as const, flows }))
  }

  const issuesOf: AcceptanceHelper['issuesOf'] = doc => {
    const graph = graphOf(doc)

    return [...cyclesOf(graph), ...graph.dangling]
  }

  const slicesOf: AcceptanceHelper['slicesOf'] = doc => {
    const graph = graphOf(doc)
    const issues = [...cyclesOf(graph), ...graph.dangling]
    if (issues.length > 0) throw new AcceptanceSlicesInvalid(issues)

    const waiting = new Map<string, number>()
    const after = new Map<string, string[]>()
    for (const flow of graph.flows) {
      const waits = graph.before.get(flow.id) ?? []
      waiting.set(flow.id, waits.length)
      for (const id of waits) after.set(id, [...after.get(id) ?? [], flow.id])
    }

    const ready: AcceptanceFlow[] = graph.flows.filter(flow => waiting.get(flow.id) === 0)
    const order: AcceptanceFlow[] = []
    while (ready.length > 0) {
      ready.sort(compare)
      const next = ready.shift()!
      order.push(next)
      for (const id of after.get(next.id) ?? []) {
        const left = waiting.get(id)! - 1
        waiting.set(id, left)
        if (left === 0) ready.push(graph.byId.get(id)!)
      }
    }
    const position = new Map(order.map((flow, at) => [flow.id, at]))

    const placedOn = new Map<string, string[]>()
    const slices: AcceptanceSlice[] = order.map((flow, at) => {
      const requirements = [...new Set([...flow.requirements, ...flow.criteria.flatMap(item => item.requirements)])]
      for (const id of requirements) placedOn.set(id, [...placedOn.get(id) ?? [], flow.id])
      const slice: AcceptanceSlice = {
        flow: flow.id,
        order: at + 1,
        title: flow.title,
        after: [...graph.before.get(flow.id) ?? []].sort((left, right) => position.get(left)! - position.get(right)!),
        creates: [...flow.creates ?? []],
        reads: [...flow.reads ?? []],
        requirements,
        criteria: flow.criteria.map(item => item.id),
        rules: [],
      }
      if (flow.area != null) slice.area = flow.area
      if (flow.app != null) slice.app = flow.app
      if (flow.step != null) slice.step = flow.step

      return slice
    })

    const bySlice = new Map(slices.map(slice => [slice.flow, slice]))
    const unsliced: string[] = []
    for (const flow of doc.flows) {
      if (sliceFlow.test(flow.id)) continue
      for (const criterion of flow.criteria) {
        const targets = flow.id === ACCEPTANCE_CROSS_FLOW
          ? [...new Set(criterion.requirements.flatMap(id => placedOn.get(id) ?? []))]
          : []
        if (targets.length === 0) {
          unsliced.push(criterion.id)
          continue
        }
        for (const target of targets) bySlice.get(target)!.rules.push(criterion.id)
      }
    }

    return { slices, unsliced }
  }

  return { slicesOf, issuesOf }
}

export const acceptanceHelper = createAcceptanceHelper()
