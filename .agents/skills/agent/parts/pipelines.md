---
name: pipelines
description: Resumable pipelines over a checkpointed StateGraph — steps and edges, the PipelinePlugin seam, and the rules for run rows, claims (one holder per run, attempts counted before the first step, PipelineClaimLost), deadlines, composed children (finished-child reuse on a parent resume), the stop signal, step guards, state size, failures and retries.
metadata:
  purposes: agent, job, state
  mentions: makePipeline, PipelineSpec, PipelinePlugin, asStep, skipWhen, nonIdempotent, makeCheckpointSaver, PipelineRunStore, PipelineRunClaim, PipelineClaimLost, claim, owner, deadlineAt, reuseChildrenSince, reuseDoneSince, pipelineStopHelper, PIPELINE_STOP_SIGNAL, CheckpointStore, maxStateChars, ctx.mark, ctx.stop, PipelineStopReason, PipelineOptions.fatal, PipelineOptions.expected, @owlmeans/agent/pipeline
---

# @owlmeans/agent — Pipelines

## Pipelines

A pipeline is a **state machine over named steps** whose position is persisted at every step
boundary, so a run killed anywhere continues from the step it stopped at rather than from zero.

```ts
const spec: PipelineSpec = {
  alias: 'vib:story:design', version: 1,
  steps: [
    { step: 'screens' },
    { step: 'ux', after: ['screens'] },
    { step: 'data', after: ['screens'] },          // runs BESIDE `ux`
    { step: 'persist', after: ['ux', 'data'] },    // joins BOTH
  ],
}

const pipeline = makePipeline<State, Deps>(spec, { steps, runs, checkpointer, fatal, expected })
await pipeline.invoke(seed, { runId, deps, scope: projectId, stop: person.signal })
await pipeline.resume(runId, { deps, from: 'data' })
```

**`StateGraph`, not the functional API.** A resume must be able to name the step it starts at, and
only a graph has named nodes; `entrypoint`/`task` identifies a task by its positional call ordinal,
which renumbers on any edit to the function — under a file watcher that is the common case, not the
corner case. The functional API stays exactly where it is, inside `makeAgentModel`'s ReAct loop.

**Edges are `after: string[]`.** Several steps naming one predecessor fan out; one step naming
several joins them, and the join waits for ALL of them (the array form of `addEdge`, which is a
barrier — separate single edges would fire on the first). Branching is `skipWhen`, never a
conditional edge: a branch expressed as an edge is invisible to a resume, while a branch expressed
as a guard is the same mechanism that makes a resume correct.

**The graph is compiled per run and the steps close over their dependencies.** Passing collaborators
through the engine's config would make a run depend on which config keys a given LangGraph minor
propagates into a node body. A closure cannot be lost.

## Pipeline plugins

```ts
interface PipelinePlugin<S, C> {
  alias: string; order?: number                     // seated by alias, run by ascending order
  enter?: (event) => void        // once per invoke/resume: mode fresh|continue|restart, inherited steps, parent
  beforeStep?: (event) => { results?: StepResults } | void   // the step WILL run; may hand it ctx.results
  afterStep?: (event) => void    // patch merged into state, BEFORE the row commit marks the step done
  passStep?: (event) => void     // reason: 'skipped' (guard) | 'failed' (optional step, run goes on)
  exit?: (event) => void         // once, with the result the caller is about to receive (a lost claim's too)
}
```

**A plugin watches a run; it never writes the state and never decides where the run stands.**
Whatever it keeps, it keeps in a store of its own. `afterStep` runs before the commit so a plugin's
own write lands before the step is durably done — a crash between the two re-runs the step rather
than leaving a done step with nothing recorded about it.

**A plugin that throws costs a warning, never the run** — unless `options.fatal` calls the error
fatal: then it takes the exact path a fatal step error takes, the row written `Failed` first and the
error rethrown (from `enter`, `passStep` and `exit` too). The runner's stop signal passes through.
`exit` runs on every way out once `enter` ran — a fatal error and a lost claim included, there as an
escaping exit whose own failure is only logged — so what a plugin holds per run is always released.

**Seating nothing changes nothing.** Every hook site is guarded, so a pipeline without plugins awaits
nothing it did not await before — its parallel steps interleave identically and its step context
has no `results` key. `tests/pipeline-compat.spec.ts` pins this with golden rows, trace lines and
progress events recorded from the runner before the seam existed; it must stay green unedited.

`asStep` passes the composing step to the child as `PipelineInvokeArgs.parent` (read-only:
pipeline, run id, step, and the parent step's `results`); the child's plugins see it on `enter`.
It also hands the child the parent's `signal`, `stop` and deadline — as an ABSOLUTE `deadlineAt`
(`deadlineHelper.of(ctx)`), so the child ends when the parent must, not later by however long the
hand-over took — and, when the composing step runs again in a continued run, `reuseDoneSince`
(below).

## Rules

**The run ROW is the authority on where a run stands — never the LangGraph checkpoint.** The
checkpoint is size-guarded and expires, so a design that reads a run's position out of it has a
silent hole exactly where a crashed run needs an answer. Every reader of a position — a resume, a
reconciler, an operator, a status endpoint — reads the row. With no checkpointer bound at all, a
resume is still correct; the checkpointer buys replay, never correctness.

**Every step is guarded twice.** The runner refuses to re-enter a step its row calls complete, and
the application's `skipWhen` reads a durable marker the step itself wrote. The first covers a clean
crash; the second covers a crash BETWEEN the side effect and the row write, which the first cannot
see. A step that does N undoable things in a loop marks a cursor with `ctx.mark`.

**An inherited step never consults `skipWhen` and never runs.** On a resume every step the row
calls complete is INHERITED: it is reported skipped, its `run` is not called, and neither is its
`skipWhen`. Whatever it kept in memory — a deps cache, a value a later step reads — is absent in a
resumed process. So a step's output that a later step needs lives in a durable artifact, and every
consumer reads the cache, then the artifact, then derives again; a consumer that trusts the cache
iterates nothing after a restart and reports success.

**A step that returns is committed complete — early or not.** The runner commits whatever `run`
returns, and only then stops the run on an expired budget or a stop (`Aborted`). A loop that returns
early on `ctx.expired()` or `ctx.stop` with units left is therefore DONE on the resume, and the units
are never done. Either finish the work or throw; a cursor (`ctx.mark`) makes a crashed loop
resumable, not an early return. A step that chains long pieces of work (agent episodes, dispute or
gate rounds) ends ITSELF at the stop between them: mark what the finished pieces produced, then
`pipelineStopHelper.check(ctx)` — it throws the runner's stop signal (reason `stop`) when `ctx.stop`
is aborted and returns otherwise. The step is NOT committed, the run ends `Aborted`, `stopped: stop`,
and a resume runs the step again from its marks (spec `pipeline.spec.ts`, cooperative stop). Without
it a stage's stop waits for every piece of the running step.

**Three ways to end a run short, and only one is a person's stop.** `PipelineResult.stopped` names
which one ended it (`budget` | `signal` | `stop`, and `inquiry` for a `Waiting` run):

| | What it is | Checked | Row |
|---|---|---|---|
| `budgetMs` / `deadlineAt` | cooperative deadline (relative, or absolute epoch ms; with both the earlier wins, on `invoke` and `resume`) | after each step commits (`ctx.expired()`) | `Aborted`, `stopped: budget` |
| `signal` | HARD kill, also handed to LangGraph | LangGraph rejects at once | `Failed` (or `Aborted`, `stopped: signal`, when a commit sees it first) |
| `stop` | the person's cooperative stop, never linked to LangGraph | at every node's entry, and after each step commits | `Aborted`, `stopped: stop` |

`signal` is never a person's stop: LangGraph returns at once while the running step carries on
detached and unattended, writing files after the caller moved on and saving its row after the rows
were cleared. `stop` lets the running steps finish and commit; at a node's entry it is RECORDED, not
thrown — every remaining node returns empty and the run ends `Aborted` once the graph drains — and
after a commit it is thrown, like the budget. A later `resume` (or `invoke` of the same run id)
continues from the next step. Steps see it as `ctx.stop` — present only when the caller passed one —
and hand it to the work they start (a nested agent loop, a composed child); a step never returns
early on it, and may end itself on it, uncompleted, between two pieces of its work
(`pipelineStopHelper.check(ctx)`, above).

**A stop thrown after a commit lets LangGraph cancel the steps running beside it.** A parallel
sibling still in its `run` is abandoned by the graph: its body carries on detached, its result is
discarded, and its own commit can still land on the row after the terminal write (the status stays
`Aborted`). A caller that rolls a stopped run back has to tolerate that late write.

**A composed child that ends `Aborted` stops the parent.** `asStep` throws the runner's stop with the
child's reason, so the composing step is NOT committed and the parent ends `Aborted` with the same
`stopped`; a resume re-enters the composing step and the child continues from its own row.
`mapping.output` sees only a `Done` child (or a `Failed` one `tolerate` accepts). Broke when violated:
a child out of budget had its partial state mapped, the composing step was committed complete, and
the child's remaining steps never ran.

**One invocation holds a run, and its attempt is counted before any step runs.** Every entry
(`invoke` on an unfinished row, `resume`) writes the row BEFORE its first step: attempts counted, a
fresh `heartbeatAt` (an old one would read as a dead run to a sweeper and be resumed beside it), the
parked inquiry dropped. A `resume` with `counted: false` (`PipelineResumeArgs`) is the same run continuing —
a run parked on a question, resumed with its answer — and leaves `attempts` as it was; it still claims (a new
`owner`, the CAS on the stored `attempts`), so a crash budget read off `attempts` counts only real tries. A store with `PipelineRunStore.claim` gets ONE atomic compare-and-set
(`PipelineRunClaim { run, expect: { attempts, owner? } | null }` — `null`: no row may exist yet):
of two invocations that loaded the same row exactly one wins, and the other throws
`PipelineClaimLost` having run nothing. The winner's `owner` (`PipelineInvokeArgs.owner`, else a
random token) and `claimedAt` are on the row and on every later save; a claiming store refuses a save
whose `owner` differs from the stored one (`PipelineClaimLost`), so a displaced invocation that wakes
up writes nothing more — no step, no terminal, no plugin write — and its caller receives the error.
A caller treats `PipelineClaimLost` as "record no terminal of my own": the row is the winner's. A
store without `claim` gets a plain save of a CONTINUED row at once — durable, not atomic; a fresh
run on it keeps its first write at its first step boundary. `createMemoryPipelineRunStore` claims by
compare-and-set (spec `pipeline-claim.spec.ts`).

**A composed child that finished is not run again when only the parent's commit was lost.** A
step that runs again in a continued run (an `invoke` on an unfinished row, or a `resume` that did not
choose that step with `from`) sees `ctx.reuseChildrenSince` = the row's `startedAt`; `asStep` passes
it as the child's `reuseDoneSince`, and a child row under that id that is `Done`, of the same
pipeline and version, and started strictly after that instant answers with its stored result — no
step of it (non-idempotent ones included) runs again (`job.reuse`). `restart`, or a step chosen by
`resume({ from })`, starts the child over. Absent, a `Done` row starts a fresh run as it always did.

**The stop signal passes through every step.** `ctx.ask` throws the runner's stop when a question
parks the run, a composing step throws it when its child stopped short, and a step throws it to end
itself at the cooperative stop (`pipelineStopHelper.signal()`, or `check(ctx)`). A step that catches it
and goes on is committed complete and a resume skips it. An adapter that must turn it into a value (a
person port answering "parked") recognizes it with `pipelineStopHelper.is(e)` (by name,
`PIPELINE_STOP_SIGNAL`, so a signal from another copy of the package counts too — the runner itself
matches it the same way — a stop thrown through another copy ends the run `Aborted`, never as a step
failure; `pipelineStopHelper` is its only public name), reads
`reasonOf(e)` (`PIPELINE_STOP_REASONS`), keeps it, and rethrows it once its step has ended.

**A pipeline state is scalars and KEYS.** Ids, revisions, markers, lists of codes — never an
artifact. The state is serialized into the row at every step boundary, so a field carrying a
document writes one copy of it per step. Over `maxStateChars` the step FAILS: refused, never
truncated, because a resume replaying from a cut-down state replays from a state that never existed.

**A step failure is an OUTCOME, not a throw.** `invoke`/`resume` return
`{ status: Failed, failedAt, error }`, because every caller has a status, a warning or a record to
write before it decides anything, and a throwing runner puts that in a `catch` where it gets
forgotten. The one exception is `options.fatal`: those are written to the row Failed FIRST and then
rethrown, so an exhausted budget cannot become a result a caller carries on from.

**A fatal error a person resolves is logged as a stop, not a failure.** `options.expected(e)` is
asked of an error `fatal` called fatal; a non-empty answer is its reason, and the run's terminal line
is `warn` `Pipeline stopped` (`reason`, `step`, `message`, no stack; event `job.stop`) instead of
`error` `Pipeline failed` (`job.fail`). Logging only — the row, `failedAt` and the rethrow are a fatal
error's either way, so a resume continues from the step. The runner knows no reason of its own: the
application passes the classifier beside its `fatal` (a platform names an exhausted balance
`out of credits`). Absent, answering nothing, or throwing (`Pipeline stop classifier failed`, warn),
the fatal error stays an `error` line.

**No default retry.** `attempts` defaults to 1, because retry budgets in this family MULTIPLY — an
outer retry around a model's own inner retry is their product. `attempts > 1` on a `nonIdempotent`
step is refused at build time: an automatic retry is exactly what that flag says must not happen.

**`nonIdempotent` marks a step whose side effect cannot be undone** — a wipe, a purge, a claim
against a rate-limited authority, a model call whose output is already on disk. `resume({ from })`
refuses to re-enter a completed one without `force`.

**A ReAct run is not a resumable unit, and that is why `makeAgentModel` still builds its
`entrypoint` inside `invoke()`.** Its state is an unbounded message list whose tool results are side
effects already applied to the world: re-entering a turn re-applies them. What IS resumable is a
pipeline — and an agent run belongs inside one of its steps.

**A run inside a step answers what it answers alone.** A graph started inside another graph's node
inherits that graph's stream mode unless it names its own, and a pipeline streams `values`: the
loop reads its result from its stream as `updates` and says so (`agent.stream(…, { streamMode:
'updates' })`). Read without the mode, the result is missing inside a step and the run answers an
empty `message` over a transcript of its opening alone — silently, whatever the model said. Any code
that reads a LangGraph stream names the mode it reads; `tests/agent-nested.spec.ts` holds the loop to it.
