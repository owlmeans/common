import type { WorkcardCapabilityNeed } from '../capabilities/types.js'
import type { FlowContractStep } from '../flow/types.js'
import type { WorkcardDesign } from '../types.js'

/** One flow step whose own request does work that takes longer than a request may. */
export interface WorkcardLongStep {
  /** The need whose work the step does while its caller waits. */
  need: WorkcardCapabilityNeed
  /** The step as a need names it: `F1#2`, with its card in a run's combined design (`US-1.F1#2`). */
  id: string
  flow: string
  /** The step's place in its flow, counted from 1. */
  at: number
  /** The card the flow belongs to, in a run's combined design. */
  unit?: string
  step: FlowContractStep
}

/**
 * Work a language model does, read off a design: whether the request that asks for it also WAITS for it.
 *
 * A request is answered within seconds — the gateway cuts a longer one off with a 504 while the server goes on unseen —
 * and a model takes longer than that. So such work is a step of the `worker` that a job runs: the person's request
 * stores the record and enqueues the job, and the screen follows the record. No test of an application shows the
 * difference, for the stand-in model of its test stack answers at once: the design is where it is seen.
 */
export interface WorkcardLongWorkHelper {
  /**
   * The steps a model or agents need names that answer a request themselves: not the worker's, reaching an endpoint that
   * is no job and changes something (a read of the result is none), with no step of the worker right after them. A need
   * nothing provides (`blockedNeedsOf`, `refusedNeedsOf`) runs nowhere and names none. In the flows' order, a step once.
   */
  requestStepsOf: (design?: Pick<WorkcardDesign, 'flow' | 'api' | 'capabilities'> | null) => WorkcardLongStep[]
  /** The model and agents needs of a design with flows that name none of its steps — nobody can tell where they run. */
  unplacedNeedsOf: (design?: Pick<WorkcardDesign, 'flow' | 'capabilities'> | null) => WorkcardCapabilityNeed[]
}
