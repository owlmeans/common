import { FlowEnd, FlowNodeKind } from './consts.js'
import { StepOutcome } from '../synapse/consts.js'
import type { FlowGraphHelper } from './graph/types.js'
import type { FlowEdge, FlowNode, FlowSchema, FlowTransition } from './types.js'

export const createFlowGraphHelper = (): FlowGraphHelper => {
  const ends: readonly string[] = Object.values(FlowEnd)

  const listOf = (on: FlowTransition['on']): string[] => Array.isArray(on) ? on : [on]

  const effectsOf = ({ effect }: FlowTransition): string[] => effect == null ? [] : Object.keys(effect)

  const edgesOf = (schema: FlowSchema): FlowEdge[] => Object.entries(schema.nodes).flatMap(([from, node]) =>
    node.transitions.map(transition => ({
      from,
      to: transition.to,
      on: listOf(transition.on),
      ...(transition.limit != null ? { limit: transition.limit } : {}),
      effects: effectsOf(transition),
      conditional: transition.when != null,
    })))

  /** What is reached from `starts` over `edges`, the starts included. */
  const spread = (starts: string[], edges: { from: string, to: string }[]): Set<string> => {
    const seen = new Set(starts)
    const queue = [...starts]
    while (queue.length > 0) {
      const at = queue.shift()
      for (const edge of edges) {
        if (edge.from === at && !seen.has(edge.to)) {
          seen.add(edge.to)
          queue.push(edge.to)
        }
      }
    }
    return seen
  }

  const inner = (schema: FlowSchema): FlowEdge[] => edgesOf(schema).filter(edge => !ends.includes(edge.to))

  const reachableOf = (schema: FlowSchema): string[] => {
    const seen = spread([schema.start], inner(schema))
    return Object.keys(schema.nodes).filter(node => seen.has(node))
  }

  const beforeOf = (schema: FlowSchema, node: string): string[] => {
    const back = inner(schema).map(edge => ({ from: edge.to, to: edge.from }))
    const parents = back.filter(edge => edge.from === node).map(edge => edge.to)
    const seen = spread(parents, back)
    return Object.keys(schema.nodes).filter(name => seen.has(name))
  }

  const aheadOf: FlowGraphHelper['aheadOf'] = (schema, node) => {
    const edges = inner(schema)
    const seen = spread(edges.filter(({ from, on }) => from === node && on.some(outcome => outcome !== StepOutcome.Skipped)).map(({ to }) => to), edges)
    return Object.keys(schema.nodes).filter(name => seen.has(name))
  }

  const flowsOf = (node: FlowNode): string[] => {
    switch (node.kind) {
      case FlowNodeKind.Flow:
      case FlowNodeKind.Each: return [node.flow]
      case FlowNodeKind.Parallel: return Object.values(node.flows)
      default: return []
    }
  }

  const endlessOf = (schema: FlowSchema): string[] | null => {
    const open = inner(schema).filter(edge => edge.limit == null)
    const state = new Map<string, 'open' | 'closed'>()
    const walk = (node: string, trail: string[]): string[] | null => {
      if (state.get(node) === 'closed') return null
      if (state.get(node) === 'open') return trail.slice(trail.indexOf(node))
      state.set(node, 'open')
      for (const edge of open.filter(edge => edge.from === node)) {
        const found = walk(edge.to, [...trail, node])
        if (found != null) return found
      }
      state.set(node, 'closed')
      return null
    }
    for (const node of Object.keys(schema.nodes)) {
      const found = walk(node, [])
      if (found != null) return found
    }
    return null
  }

  return { edgesOf, reachableOf, beforeOf, aheadOf, flowsOf, endlessOf }
}

export const flowGraphHelper = createFlowGraphHelper()
