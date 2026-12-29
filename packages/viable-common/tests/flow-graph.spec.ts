import { describe, expect, test } from 'bun:test'
import { FlowEnd, flowGraphHelper, FlowNodeKind, StepOutcome, type FlowNode, type FlowSchema, type FlowTransition } from '../src/index.js'

const node = (...transitions: FlowTransition[]): FlowNode => ({ kind: FlowNodeKind.Operation, operation: 'noop', transitions })
const schema = (nodes: Record<string, FlowNode>): FlowSchema =>
  ({ flow: 'vib:test', version: 1, title: 'Test', inputs: [], start: Object.keys(nodes)[0], nodes })

describe('viable-common - a flow as a graph', () => {
  const rework = schema({
    write: node({ on: StepOutcome.Done, to: 'check' }),
    check: node(
      { on: 'conflict', to: 'write', limit: 2, effect: { escalate: { scope: 'next' } } },
      { on: [StepOutcome.Done, 'conflict'], to: FlowEnd.Done },
    ),
    orphan: node({ on: StepOutcome.Done, to: FlowEnd.Done }),
  })

  test('reads its edges, what a run can enter and what can have run before a node', () => {
    expect(flowGraphHelper.edgesOf(rework)[1])
      .toEqual({ from: 'check', to: 'write', on: ['conflict'], limit: 2, effects: ['escalate'], conditional: false })
    expect(flowGraphHelper.reachableOf(rework)).toEqual(['write', 'check'])
    expect(flowGraphHelper.beforeOf(rework, 'write')).toEqual(['write', 'check'])
    expect(flowGraphHelper.beforeOf(rework, 'orphan')).toEqual([])
  })

  test('leaves out what only a skipped step leads to, once that step works', () => {
    const either = schema({
      strict: node({ on: StepOutcome.Skipped, to: 'composed' }, { on: StepOutcome.Done, to: 'tests' }),
      composed: node({ on: StepOutcome.Done, to: 'tests' }),
      tests: node({ on: StepOutcome.Done, to: FlowEnd.Done }),
    })
    expect(flowGraphHelper.aheadOf(either, 'strict')).toEqual(['tests'])
    expect(flowGraphHelper.aheadOf(either, 'composed')).toEqual(['tests'])
    expect(flowGraphHelper.aheadOf(rework, 'check')).toEqual(['write', 'check'])
  })

  test('a cycle ends only through an edge with a limit', () => {
    expect(flowGraphHelper.endlessOf(rework)).toBeNull()
    const endless = schema({
      a: node({ on: StepOutcome.Done, to: 'b' }),
      b: node({ on: StepOutcome.Done, to: 'c' }),
      c: node({ on: StepOutcome.Failed, to: 'b' }, { on: StepOutcome.Done, to: FlowEnd.Done }),
    })
    expect(flowGraphHelper.endlessOf(endless)).toEqual(['b', 'c'])
  })

  test('names the flows a node starts', () => {
    const transitions: FlowTransition[] = [{ on: StepOutcome.Done, to: FlowEnd.Done }]
    expect(flowGraphHelper.flowsOf({ kind: FlowNodeKind.Parallel, flows: { api: 'vib:dev:backend', web: 'vib:dev:frontend' }, transitions }))
      .toEqual(['vib:dev:backend', 'vib:dev:frontend'])
    expect(flowGraphHelper.flowsOf(node(...transitions))).toEqual([])
  })
})
