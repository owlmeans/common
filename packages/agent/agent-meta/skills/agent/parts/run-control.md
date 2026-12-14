---
name: run-control
description: Bounding and steering an agent run and scheduling units of work — the run deadline (deadlineAt, AgentResult.expired), the idle hook that re-asks a run where it would end (onIdle, idleNudges), model fallbacks inside the loop, absolute deadlines handed down (deadlineHelper), and the ready queue that starts work by dependencies and write sets (readyQueueHelper).
metadata:
  purposes: agent, job
  mentions: deadlineAt, AgentResult.expired, AGENT_EXPIRED_NOTE, onIdle, AgentIdleHook, idleNudges, AGENT_IDLE_NUDGES, fallbacks, deadlineHelper, readyQueueHelper, ReadyItem, ReadyOutcome, ReadyQueueOptions, ReadyQueueError, READY_WRITES_ALL, DEFAULT_READY_CONCURRENCY
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/agent — Run control

Every option here is optional; absent, a run behaves exactly as one without it.

## The run deadline — `deadlineAt`

`AgentOptions.deadlineAt` and `invoke(input, { deadlineAt })` are wall clocks in epoch milliseconds;
the EARLIER of the two applies (`deadlineHelper.earliest`).

- It is checked between rounds: no model call starts after it.
- Every model call but a stop summary gets an `AbortSignal.timeout` for what is left as its stream
  signal, so a call still answering at the deadline is cut. The cut is caught inside the round — it
  never fails the run (unlike an abort from the person's `stop`, which is why `stop` is never handed
  to a model call).
- A run that meets it ends with what it did so far: `AgentResult.expired: true`, `message` = the
  last answer that arrived before it, and `autoFinish` finalizes with `AGENT_EXPIRED_NOTE`. Tools
  already running finish; an answer without tool calls at the deadline ends the run without reading
  the inbox (nothing would answer it).
- A run inside a pipeline step takes the step's deadline: `deadlineHelper.of(ctx)`.

## The idle hook — `onIdle`

Where a run would end — an answer without tool calls, not stopped, before the deadline — the idle
hooks are asked first: `AgentOptions.onIdle`, then every plugin's `onIdle` in plugin order (a
read-only run asks the caller's hook only: a plugin is taken to write). A non-empty text re-asks the
model with it as a human turn; the texts of several hooks join with a blank line. `null` or empty
from all of them lets the run end as it always did. A hook that throws is logged and counts as
`null`.

- At most `idleNudges` re-asks per run (default `AGENT_IDLE_NUDGES`, 3); past them the run ends.
- A nudge never reads the inbox: the round it brings drains it as every round does, and only the
  end — no hook with anything left to say — calls `drainOrClose()`.
- Use it for "you stopped before the work is done" checks (an unfinished plan, a missing finish
  call), never to stretch a run past its budget — the deadline still ends it.

## Model fallbacks inside the loop — `fallbacks`

`AgentOptions.fallbacks: BaseChatModel[]` answers the run after the answering model failed a call
with an error that is not `fatal` (its client's own retries spent): the SAME round is asked of the
next fallback that accepts what the transcript carries (media), with the run's tools bound to it,
and the run stays on that model. Its provider plugin marks the rounds from then on (one cache
prefix rewrite). A `fatal` error never switches; the last fallback's failure fails the run; absent
or empty, the first failure fails the run. The spectator and billing see the answering model's id.

## Absolute deadlines — `deadlineHelper`

A budget handed down as "milliseconds left" drifts by every hop's latency; an absolute deadline
means the same instant to every step, child run, tool and port it reaches. All members are total —
`undefined` is "no deadline", never an error:

| Member | Answers |
|---|---|
| `of(source)` | the deadline `source.remainingMs()` names (a step context is a source) |
| `earliest(...deadlines)` | the earliest given, ignoring absent ones |
| `remaining(deadlineAt?)` | milliseconds left, never negative |
| `passed(deadlineAt?)` | whether it has passed — never without one |

## The ready queue — `readyQueueHelper`

`run(items, work, options?)` starts an item as soon as every key in its `after` finished `done`
and no running item writes where it writes, within `concurrency` (default
`DEFAULT_READY_CONCURRENCY`, 1 — serial) — never in fixed waves that wait for their slowest member.

- **Write sets.** `writes` lists repository-relative files or folders. Two items whose entries
  overlap (`overlaps`: the same path, or a folder holding the other — never a shared name prefix)
  never run together. An item without `writes` conflicts with nothing — except an item holding
  `READY_WRITES_ALL` (`*`), which runs ALONE, beside nothing at all. `.` and the empty path overlap
  every write entry, but unlike `*` not an item without writes. `options.conflicts` replaces the
  overlap rule (the `*` rule stays).
- **Order.** Of several ready items the one given first starts first; `outcomes` come back in the
  given order whatever order they ran in, so a caller merging them merges deterministically.
  `started` lists keys in start order; `readyAt`/`startedAt` show how long a conflict or the cap held
  an item back.
- **Failures are outcomes.** A work that throws (even synchronously) is `failed` with its `error`;
  everything waiting on it is `skipped` (`dependency`, `blockedBy`), transitively, and every
  independent item still runs.
- **Deadline and stop.** Past `deadlineAt`, or once `stop` aborted, no item starts; the rest are
  `skipped` (`deadline` / `stop`) and `stopped` says which. Running items finish. Each work receives
  `{ deadlineAt, stop }` to pass on.
- **A wrong list throws before anything starts.** `validate` (also run by `run`) throws
  `ReadyQueueError` naming EVERY fault: duplicate keys, unknown dependencies, cycles. An empty list is
  nothing to do.

Specs: `agent-deadline.spec.ts`, `agent-idle.spec.ts`, `agent-fallbacks.spec.ts`,
`pipeline-deadline.spec.ts` (the helper too), `ready-queue.spec.ts`.
