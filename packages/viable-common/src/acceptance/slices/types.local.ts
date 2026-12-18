import type { AcceptanceFlow } from '../types.js'
import type { AcceptanceSliceIssue } from './types.js'

/** The slice flows of one document and the waits between them. */
export interface Graph {
  flows: AcceptanceFlow[]
  byId: Map<string, AcceptanceFlow>
  /** flow id → the flows it waits for, in build-order key order, each once. */
  before: Map<string, string[]>
  dangling: AcceptanceSliceIssue[]
}

/** A creator-before-reader edge, before it is known to close no circle. */
export interface InferredEdge {
  reader: AcceptanceFlow
  creator: AcceptanceFlow
}
