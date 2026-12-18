import { describe, expect, test } from 'bun:test'
import { PipelineRunStatus } from '@owlmeans/agent-common'
import type { PipelineSpec } from '@owlmeans/agent-common'
import { createMemoryPipelineRunStore, deadlineHelper, makePipeline } from '../src/index.js'
import type { PipelineRunContext } from '../src/index.js'

/**
 * Absolute deadlines.
 *
 * A budget handed down as "milliseconds left" drifts by every hop; a deadline is one instant for the
 * whole tree. A composed child ends when its parent must, a run can be given its deadline directly,
 * and the earlier of a budget and a deadline wins.
 */

interface State extends Record<string, unknown> { seen?: number, child?: number }

interface Deps { deadlines: Record<string, number | undefined> }

const parentSpec: PipelineSpec = {
  alias: 'deadline-parent',
  version: 1,
  steps: [{ step: 'own' }, { step: 'nested', after: ['own'] }],
}

const childSpec: PipelineSpec = { alias: 'deadline-child', version: 1, steps: [{ step: 'inner' }] }

const record = (step: string) => async (_state: Readonly<State>, ctx: PipelineRunContext<State, Deps>): Promise<Partial<State>> => {
  ctx.deps.deadlines[step] = deadlineHelper.of(ctx)

  return {}
}

const sleep = async (ms: number): Promise<void> => await new Promise(resolve => setTimeout(resolve, ms))

describe('agent — deadlines through composed runs', () => {
  test('a child sees its parent\'s deadline, not a fresh budget started at the hand-over', async () => {
    const runs = createMemoryPipelineRunStore()
    const child = makePipeline<State, Deps>(childSpec, { runs, steps: [{ step: 'inner', run: record('inner') }] })
    const parent = makePipeline<State, Deps>(parentSpec, {
      runs,
      steps: [
        { step: 'own', run: async (state, ctx) => { await record('own')(state, ctx); await sleep(30); return {} } },
        child.asStep<State>('nested', { input: () => ({}), output: () => ({}) }),
      ],
    })

    const deps: Deps = { deadlines: {} }
    const before = Date.now()
    const result = await parent.invoke({}, { runId: 'p', deps, scope: 's', budgetMs: 10_000 })

    expect(result.status).toBe(PipelineRunStatus.Done)
    const own = deps.deadlines.own!
    const inner = deps.deadlines.inner!
    expect(own).toBeGreaterThanOrEqual(before + 10_000)
    // The same instant on both sides of the hand-over — the 30 ms the parent spent did not move it.
    expect(Math.abs(inner - own)).toBeLessThanOrEqual(5)
  })

  test('a child that outlives the parent\'s deadline stops the parent for its budget', async () => {
    const runs = createMemoryPipelineRunStore()
    const child = makePipeline<State, Deps>(childSpec, {
      runs, steps: [{ step: 'inner', run: async () => { await sleep(40); return { child: 1 } } }],
    })
    const parent = makePipeline<State, Deps>(parentSpec, {
      runs,
      steps: [
        { step: 'own', run: async () => ({ seen: 1 }) },
        child.asStep<State>('nested', { input: () => ({}), output: out => ({ child: out.child }) }),
      ],
    })

    const result = await parent.invoke({}, { runId: 'tight', deps: { deadlines: {} }, scope: 's', deadlineAt: Date.now() + 20 })

    expect(result.status).toBe(PipelineRunStatus.Aborted)
    expect(result.stopped).toBe('budget')
    expect(result.pending).toEqual(['nested'])
    expect((await runs.load('tight/nested'))?.status).toBe(PipelineRunStatus.Aborted)
  })

  test('a run given a deadline directly stops at the first boundary past it', async () => {
    const pipeline = makePipeline<State, Deps>(parentSpec, {
      runs: createMemoryPipelineRunStore(),
      steps: [
        { step: 'own', run: async () => { await sleep(15); return { seen: 1 } } },
        { step: 'nested', run: async () => ({ child: 1 }) },
      ],
    })

    const result = await pipeline.invoke({}, { runId: 'direct', deps: { deadlines: {} }, scope: 's', deadlineAt: Date.now() + 5 })

    expect(result.status).toBe(PipelineRunStatus.Aborted)
    expect(result.completed).toEqual(['own'])
    expect(result.stopped).toBe('budget')
  })

  test('with a budget and a deadline the earlier one wins, on invoke and on resume', async () => {
    const steps = [
      { step: 'own', run: record('own') },
      { step: 'nested', run: async (_s: Readonly<State>, ctx: PipelineRunContext<State, Deps>) => {
        if (ctx.deps.deadlines.fail != null) throw new Error('refused')
        return record('nested')(_s, ctx)
      } },
    ]
    const runs = createMemoryPipelineRunStore()
    const pipeline = makePipeline<State, Deps>(parentSpec, { runs, steps })

    const soon = Date.now() + 5_000
    const deps: Deps = { deadlines: { fail: 1 } }
    await pipeline.invoke({}, { runId: 'both', deps, scope: 's', budgetMs: 60_000, deadlineAt: soon })
    // Read back through `remainingMs`, so within the millisecond the two clock reads straddle.
    expect(Math.abs(deps.deadlines.own! - soon)).toBeLessThanOrEqual(2)

    const later = Date.now() + 120_000
    const again: Deps = { deadlines: {} }
    const resumed = await pipeline.resume('both', { deps: again, budgetMs: 2_000, deadlineAt: later })
    expect(resumed.status).toBe(PipelineRunStatus.Done)
    expect(again.deadlines.nested!).toBeLessThan(later - 100_000)
  })

  test('a run with neither has no deadline, and its child has none either', async () => {
    const runs = createMemoryPipelineRunStore()
    const child = makePipeline<State, Deps>(childSpec, { runs, steps: [{ step: 'inner', run: record('inner') }] })
    const parent = makePipeline<State, Deps>(parentSpec, {
      runs,
      steps: [{ step: 'own', run: record('own') }, child.asStep<State>('nested', { input: () => ({}), output: () => ({}) })],
    })

    const deps: Deps = { deadlines: {} }
    await parent.invoke({}, { runId: 'open', deps, scope: 's' })

    expect(Object.keys(deps.deadlines).sort()).toEqual(['inner', 'own'])
    expect(deps.deadlines.own).toBeUndefined()
    expect(deps.deadlines.inner).toBeUndefined()
  })
})

describe('agent — the deadline helper', () => {
  test('reads a deadline off anything that knows its remaining budget', () => {
    const now = Date.now()
    expect(deadlineHelper.of({ remainingMs: () => 1_000 })).toBeGreaterThanOrEqual(now + 1_000)
    expect(deadlineHelper.of({ remainingMs: () => undefined })).toBeUndefined()
  })

  test('the earliest given deadline wins; none given is none', () => {
    expect(deadlineHelper.earliest(30, undefined, 10, 20)).toBe(10)
    expect(deadlineHelper.earliest(undefined, undefined)).toBeUndefined()
    expect(deadlineHelper.earliest()).toBeUndefined()
  })

  test('what is left never goes negative, and no deadline never passes', () => {
    expect(deadlineHelper.remaining(Date.now() - 1_000)).toBe(0)
    expect(deadlineHelper.remaining(Date.now() + 60_000)).toBeGreaterThan(59_000)
    expect(deadlineHelper.remaining(undefined)).toBeUndefined()
    expect(deadlineHelper.passed(Date.now() - 1)).toBe(true)
    expect(deadlineHelper.passed(Date.now() + 60_000)).toBe(false)
    expect(deadlineHelper.passed(undefined)).toBe(false)
  })
})
