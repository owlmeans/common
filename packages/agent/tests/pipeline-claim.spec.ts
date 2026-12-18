import { describe, expect, test } from 'bun:test'
import { PipelineClaimLost, PipelineRunStatus } from '@owlmeans/agent-common'
import type { PipelineRun, PipelineSpec } from '@owlmeans/agent-common'
import { createMemoryPipelineRunStore, makePipeline } from '../src/index.js'
import type { PipelineModel, PipelinePlugin, PipelineRunStore, PipelineStep } from '../src/index.js'

/**
 * Who holds a run.
 *
 * A run's row is claimed BEFORE its first step runs: by the store's compare-and-set when it has one
 * (exactly one of two racing invocations wins, and the loser runs nothing), else by a plain save of a
 * continued row (durable, not atomic). Either way the attempt is on the stored row before any work, so
 * a process killed before its first step boundary has still spent it — the count never goes back.
 */

interface State extends Record<string, unknown> { value?: number }

interface Deps {
  calls: Record<string, number>
  fail: Set<string>
  /** A step named here parks until the test releases it: a process that dies mid-step, or a slow one. */
  hold?: { step: string, started: () => void, release: Promise<void> }
}

const linear: PipelineSpec = {
  alias: 'claimed',
  version: 1,
  steps: [{ step: 'a' }, { step: 'b', after: ['a'] }],
}

const build = (runs: PipelineRunStore, plugins?: PipelinePlugin<State, Deps>[]): PipelineModel<State, Deps> => {
  const steps: PipelineStep<State, Deps>[] = linear.steps.map(declared => ({
    step: declared.step,
    run: async (state, ctx) => {
      ctx.deps.calls[declared.step] = (ctx.deps.calls[declared.step] ?? 0) + 1
      if (ctx.deps.hold?.step === declared.step) {
        ctx.deps.hold.started()
        await ctx.deps.hold.release
      }
      if (ctx.deps.fail.has(declared.step)) {
        throw new Error(`${declared.step} refused`)
      }

      return { value: (state.value ?? 0) + 1 }
    },
  }))

  return makePipeline<State, Deps>(linear, { steps, runs, ...(plugins != null ? { plugins } : {}) })
}

const deps = (fail: string[] = [], hold?: Deps['hold']): Deps => ({ calls: {}, fail: new Set(fail), ...(hold != null ? { hold } : {}) })

/** A step that parks until released, and a promise that settles once it is running. */
const parked = (step: string): { hold: NonNullable<Deps['hold']>, running: Promise<void>, release: () => void } => {
  let started!: () => void
  let release!: () => void
  const running = new Promise<void>(resolve => { started = resolve })
  const released = new Promise<void>(resolve => { release = resolve })

  return { hold: { step, started, release: released }, running, release }
}

/** The memory store behind a `load` that answers only once BOTH invocations asked — they read the same row. */
const barrierStore = (inner: PipelineRunStore = createMemoryPipelineRunStore(), parties = 2): PipelineRunStore => {
  let waiting = 0
  let open!: () => void
  const gate = new Promise<void>(resolve => { open = resolve })

  return {
    ...inner,
    load: async runId => {
      const row = await inner.load(runId)
      if (++waiting >= parties) open()
      await gate

      return row
    },
  }
}

/** The same store without `claim`: the shape a platform wrapper exposes. */
const claimless = (inner: PipelineRunStore): PipelineRunStore => ({
  load: async runId => await inner.load(runId),
  save: async run => { await inner.save(run) },
  find: async query => await inner.find(query),
})

const rowOf = (runId: string, patch: Partial<PipelineRun> = {}): PipelineRun => ({
  runId,
  pipeline: 'claimed',
  version: 1,
  scope: 's',
  status: PipelineRunStatus.Failed,
  completed: ['a'],
  pending: ['b'],
  state: '{"value":1}',
  stateChars: 11,
  warnings: [],
  attempts: 0,
  startedAt: '2026-12-10T00:00:00.000Z',
  heartbeatAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
  ...patch,
})

describe('agent — the memory run store claims by compare-and-set', () => {
  test('a claim wins only while the stored row is what the claimant loaded', async () => {
    const runs = createMemoryPipelineRunStore()

    expect(await runs.claim!({ run: rowOf('r', { attempts: 0, owner: 'A' }), expect: null })).toBe(true)
    // Somebody already inserted the row: "no row yet" no longer holds.
    expect(await runs.claim!({ run: rowOf('r', { attempts: 0, owner: 'B' }), expect: null })).toBe(false)
    // A stale attempt count, a different holder, a holder where none was — each refused.
    expect(await runs.claim!({ run: rowOf('r', { attempts: 1, owner: 'B' }), expect: { attempts: 1, owner: 'A' } })).toBe(false)
    expect(await runs.claim!({ run: rowOf('r', { attempts: 1, owner: 'B' }), expect: { attempts: 0, owner: 'C' } })).toBe(false)
    expect(await runs.claim!({ run: rowOf('r', { attempts: 1, owner: 'B' }), expect: { attempts: 0 } })).toBe(false)

    expect(await runs.claim!({ run: rowOf('r', { attempts: 1, owner: 'B' }), expect: { attempts: 0, owner: 'A' } })).toBe(true)
    const held = await runs.load('r')
    expect(held?.owner).toBe('B')
    expect(held?.attempts).toBe(1)
  })

  test('a row no claim wrote is claimed by expecting it without a holder', async () => {
    const runs = createMemoryPipelineRunStore()
    await runs.save(rowOf('legacy', { attempts: 3 }))

    expect(await runs.claim!({ run: rowOf('legacy', { attempts: 4, owner: 'A' }), expect: { attempts: 3, owner: 'B' } })).toBe(false)
    expect(await runs.claim!({ run: rowOf('legacy', { attempts: 4, owner: 'A' }), expect: { attempts: 3 } })).toBe(true)
  })

  test('a save by a displaced holder is refused; a save naming the holder or no holder lands', async () => {
    const runs = createMemoryPipelineRunStore()
    await runs.claim!({ run: rowOf('r', { owner: 'A' }), expect: null })
    await runs.claim!({ run: rowOf('r', { attempts: 1, owner: 'B' }), expect: { attempts: 0, owner: 'A' } })

    await expect(runs.save(rowOf('r', { owner: 'A', note: 'late' }))).rejects.toBeInstanceOf(PipelineClaimLost)
    expect((await runs.load('r'))?.note).toBeUndefined()

    await runs.save(rowOf('r', { attempts: 1, owner: 'B', note: 'holder' }))
    expect((await runs.load('r'))?.note).toBe('holder')

    // A writer that never claimed — a guard, an operator tool — is not fenced.
    await runs.save(rowOf('r', { attempts: 1, note: 'unclaimed' }))
    expect((await runs.load('r'))?.note).toBe('unclaimed')
  })
})

describe('agent — a run is claimed before its first step', () => {
  test('two invocations of one continued run race: exactly one wins, the loser runs nothing', async () => {
    const shared = createMemoryPipelineRunStore()
    const first = deps(['b'])
    expect((await build(shared).invoke({}, { runId: 'race', deps: first, scope: 's' })).status).toBe(PipelineRunStatus.Failed)

    const runs = barrierStore(shared)
    const one = deps()
    const two = deps()
    const settled = await Promise.allSettled([
      build(runs).invoke({}, { runId: 'race', deps: one, scope: 's', owner: 'one' }),
      build(runs).invoke({}, { runId: 'race', deps: two, scope: 's', owner: 'two' }),
    ])

    const won = settled.filter(outcome => outcome.status === 'fulfilled')
    const lost = settled.filter(outcome => outcome.status === 'rejected')
    expect(won).toHaveLength(1)
    expect(lost).toHaveLength(1)
    expect((lost[0] as PromiseRejectedResult).reason).toBeInstanceOf(PipelineClaimLost)
    // The failed step ran ONCE across both: the loser was refused before any of its steps.
    expect((one.calls.b ?? 0) + (two.calls.b ?? 0)).toBe(1)

    const row = await shared.load('race')
    expect(row?.status).toBe(PipelineRunStatus.Done)
    expect(row?.attempts).toBe(1)
    expect(row?.owner).toBe(settled[0].status === 'fulfilled' ? 'one' : 'two')
    expect(row?.claimedAt).toBeString()
  })

  test('two resumes of one run race: exactly one wins', async () => {
    const shared = createMemoryPipelineRunStore()
    await build(shared).invoke({}, { runId: 'resumed', deps: deps(['b']), scope: 's' })

    const runs = barrierStore(shared)
    const one = deps()
    const two = deps()
    const settled = await Promise.allSettled([
      build(runs).resume('resumed', { deps: one }),
      build(runs).resume('resumed', { deps: two }),
    ])

    expect(settled.filter(outcome => outcome.status === 'fulfilled')).toHaveLength(1)
    const loser = settled.find(outcome => outcome.status === 'rejected') as PromiseRejectedResult
    expect(loser.reason).toBeInstanceOf(PipelineClaimLost)
    expect((one.calls.b ?? 0) + (two.calls.b ?? 0)).toBe(1)
    expect((await shared.load('resumed'))?.attempts).toBe(1)
  })

  test('two first starts of an unseen run race: exactly one inserts it', async () => {
    const shared = createMemoryPipelineRunStore()
    const runs = barrierStore(shared)
    const one = deps()
    const two = deps()
    const settled = await Promise.allSettled([
      build(runs).invoke({}, { runId: 'fresh', deps: one, scope: 's' }),
      build(runs).invoke({}, { runId: 'fresh', deps: two, scope: 's' }),
    ])

    expect(settled.filter(outcome => outcome.status === 'fulfilled')).toHaveLength(1)
    expect((one.calls.a ?? 0) + (two.calls.a ?? 0)).toBe(1)
    expect((await shared.load('fresh'))?.attempts).toBe(0)
  })

  for (const [label, wrap] of [
    ['a claiming store', (inner: PipelineRunStore) => inner],
    ['a store without claim', claimless],
  ] as const) {
    test(`${label}: a kill before the first step boundary still counts the attempt`, async () => {
      const shared = createMemoryPipelineRunStore()
      const runs = wrap(shared)
      expect((await build(runs).invoke({}, { runId: 'killed', deps: deps(['b']), scope: 's' })).status).toBe(PipelineRunStatus.Failed)
      const failed = await shared.load('killed')
      expect(failed?.attempts).toBe(0)
      await new Promise(resolve => setTimeout(resolve, 5))

      // The process dies inside `b`, before any mark or step boundary — its promise never settles.
      const dying = parked('b')
      void build(runs).invoke({}, { runId: 'killed', deps: deps([], dying.hold), scope: 's' })
      await dying.running

      const midway = await shared.load('killed')
      expect(midway?.attempts).toBe(1)
      expect(midway?.status).toBe(PipelineRunStatus.Running)
      expect(midway?.completed).toEqual(['a'])
      // A fresh heartbeat with it: a running row with the last holder's would read as a dead run.
      expect(midway!.heartbeatAt > failed!.heartbeatAt).toBe(true)

      // The next process counts on from there: the count never goes back.
      const next = deps()
      const result = await build(runs).invoke({}, { runId: 'killed', deps: next, scope: 's' })
      expect(result.status).toBe(PipelineRunStatus.Done)
      expect(next.calls).toEqual({ b: 1 })
      expect((await shared.load('killed'))?.attempts).toBe(2)
    })
  }

  test('a fresh run killed before its first boundary is on the row, so the next entry continues it', async () => {
    const runs = createMemoryPipelineRunStore()
    const dying = parked('a')
    void build(runs).invoke({}, { runId: 'young', deps: deps([], dying.hold), scope: 's' })
    await dying.running

    const midway = await runs.load('young')
    expect(midway?.status).toBe(PipelineRunStatus.Running)
    expect(midway?.attempts).toBe(0)

    const result = await build(runs).invoke({}, { runId: 'young', deps: deps(), scope: 's' })
    expect(result.status).toBe(PipelineRunStatus.Done)
    expect((await runs.load('young'))?.attempts).toBe(1)
  })

  test('a displaced invocation that wakes up writes nothing more and is told it lost', async () => {
    const runs = createMemoryPipelineRunStore()
    await build(runs).invoke({}, { runId: 'stale', deps: deps(['b']), scope: 's' })

    // A slow holder: still inside `b` when it is taken for dead and the run resumed elsewhere.
    const slow = parked('b')
    const displaced = build(runs).invoke({}, { runId: 'stale', deps: deps([], slow.hold), scope: 's', owner: 'slow' })
    await slow.running

    const resumed = await build(runs).resume('stale', { deps: deps(), owner: 'fresh' })
    expect(resumed.status).toBe(PipelineRunStatus.Done)
    const before = await runs.load('stale')

    slow.release()
    await expect(displaced).rejects.toBeInstanceOf(PipelineClaimLost)

    // The row is still the winner's: no step commit, no terminal of the loser landed on it.
    const after = await runs.load('stale')
    expect(after).toEqual(before)
    expect(after?.owner).toBe('fresh')
    expect(after?.status).toBe(PipelineRunStatus.Done)
    expect(after?.attempts).toBe(2)
  })

  test('a displaced invocation still runs the plugins\' exit once, with the refusal, before it is told it lost', async () => {
    const runs = createMemoryPipelineRunStore()
    await build(runs).invoke({}, { runId: 'exited', deps: deps(['b']), scope: 's' })
    const seen: string[] = []
    const plugins: PipelinePlugin<State, Deps>[] = [
      {
        alias: 'ledger',
        enter: ({ runId }) => { seen.push(`enter:${runId}`) },
        exit: ({ runId, result }) => { seen.push(`exit:${runId}:${result.error instanceof PipelineClaimLost}`) },
      },
      // An exit that fails on the way out never replaces the refusal the caller receives.
      { alias: 'broken', order: 60, exit: () => { throw new Error('exit failed') } },
    ]

    const slow = parked('b')
    const displaced = build(runs, plugins).invoke({}, { runId: 'exited', deps: deps([], slow.hold), scope: 's', owner: 'slow' })
    await slow.running
    await build(runs).resume('exited', { deps: deps(), owner: 'fresh' })

    slow.release()
    await expect(displaced).rejects.toBeInstanceOf(PipelineClaimLost)
    expect(seen).toEqual(['enter:exited', 'exit:exited:true'])
  })

  test('a claim refused on the stored row raises before the caller pays for any step', async () => {
    const runs = createMemoryPipelineRunStore()
    await build(runs).invoke({}, { runId: 'refused', deps: deps(['b']), scope: 's' })
    const refusing: PipelineRunStore = { ...runs, claim: async () => false }

    const calls = deps()
    await expect(build(refusing).invoke({}, { runId: 'refused', deps: calls, scope: 's' }))
      .rejects.toBeInstanceOf(PipelineClaimLost)
    expect(calls.calls).toEqual({})
    // The stored row is untouched: the run is still where the last holder left it.
    expect((await runs.load('refused'))?.status).toBe(PipelineRunStatus.Failed)
    expect((await runs.load('refused'))?.attempts).toBe(0)
  })
})
