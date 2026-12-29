import type { FlowEdge, FlowNode, FlowSchema } from '../types.js'

/** Reads a flow schema as a graph — the interpreter's checks and the Research panel's diagrams share it. */
export interface FlowGraphHelper {
  /** Every edge, in declaration order; the ends are `$done`, `$fail` and `$park`. */
  edgesOf: (schema: FlowSchema) => FlowEdge[]
  /** The nodes a run can enter, from the start on. */
  reachableOf: (schema: FlowSchema) => string[]
  /** The nodes that can have run before this one. */
  beforeOf: (schema: FlowSchema, node: string) => string[]
  /** The nodes a run can still come to from one it is working on: that one was not skipped, so what only a skip leads to is out. */
  aheadOf: (schema: FlowSchema, node: string) => string[]
  /** The flows a node starts. */
  flowsOf: (node: FlowNode) => string[]
  /** A cycle no limited edge breaks, as its nodes; `null` when every one ends. */
  endlessOf: (schema: FlowSchema) => string[] | null
}
