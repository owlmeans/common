---
name: run-control
description: Bounding and steering an agent run — the run deadline (deadlineAt, AgentResult.expired), the idle hook that re-asks a run where it would end (onIdle, idleNudges), shortening old tool results (shortenResults), model fallbacks inside the loop, and absolute deadlines handed down (deadlineHelper).
metadata:
  purposes: agent, job
  mentions: deadlineAt, AgentResult.expired, AGENT_EXPIRED_NOTE, AGENT_EXPIRED_TOOL_RESULT, callIdleMs, AGENT_CALL_IDLE_MS, AGENT_CALL_STALLED, onRetry, AGENT_DISCARDED_RETRIES, AgentCallDiscardedError, streamHelper, onIdle, AgentIdleHook, idleNudges, AGENT_IDLE_NUDGES, shortenResults, AgentResultsHook, fallbacks, deadlineHelper
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/agent — Run control

Every option here is optional; absent, a run behaves exactly as one without it.

## The run deadline — `deadlineAt`

`AgentOptions.deadlineAt` and `invoke(input, { deadlineAt })` are wall clocks in epoch milliseconds;
the EARLIER of the two applies (`deadlineHelper.earliest`).

- It is checked between rounds: no model call starts after it — nor a fallback after a failed call.
- Neither the deadline nor the person's `stop` cuts a model call: neither reaches it as a signal. The
  provider charges a call whatever cuts it, and an abort inside the loop's task would fail the whole run and
  be neither billed nor traced. A call that started before the deadline answers in full and is
  spectated like any other; a run may therefore end up to one call's length past its deadline.
- The ONE thing that cuts a call is its own silence: `AgentOptions.callIdleMs` (`AGENT_CALL_IDLE_MS`, 10
  minutes, when absent; 0 or less: no limit). The stream is read through `streamHelper.guarded` — every chunk
  re-arms the limit, so it is no total cap — and one silent for longer has its request aborted and fails with
  `AGENT_CALL_STALLED`: the round goes to a fallback, else the run fails. Without it a stream held open by its
  provider held the run, and the person's stop with it, for as long as the connection lived. A caller that
  must answer sooner than a call may take (a tool with its own time) bounds its own wait for the run and
  leaves it behind.
- An answer whose stream ended without its provider's end mark is no answer (`LlmPlugin.discards`): it is spectated, none of its calls
  runs, and the same model is asked the same round again, `AGENT_DISCARDED_RETRIES` times; past that it is a failed call
  (`AgentCallDiscardedError`) like any other. `AgentOptions.onRetry({ error, action, model })` is told of every call whose round is
  asked again, for whatever reason: the only place a host can count failures that the run survived.
- An answer that arrives past the deadline is kept, but nothing it asks for starts: each of its tool
  calls is answered unrun with `AGENT_EXPIRED_TOOL_RESULT`, and the run ends.
- A run that meets it ends with what it did so far: `AgentResult.expired: true`, `message` = the
  last answer that arrived, and `autoFinish` finalizes with `AGENT_EXPIRED_NOTE`. Tools already
  running finish; an answer without tool calls at the deadline ends the run without reading the inbox
  (nothing would answer it).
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

## Shortening tool results — `shortenResults`

After every round of tools, before the model is asked again, `shortenResults(messages, turn)` may answer new text
for tool results, by `tool_call_id`; `null` leaves the transcript as it is. A result keeps its place, its call and
its status, and the transcript keeps the new text: every later round is asked over it, and `AgentResult.messages`
holds it. A hook that throws is logged and counts as `null`; an id no result carries is ignored.

- A change re-writes the provider's prompt cache from the first changed message on. Shorten many old results in one
  round, once a budget is passed — never one a round.
- Leave in the text what the model needs to ask again: which tool, which target, how to read it whole.

## Model fallbacks inside the loop — `fallbacks`

`AgentOptions.fallbacks: BaseChatModel[]` answers the run after the answering model failed a call
with an error that is not `fatal` (its client's own retries spent): the SAME round is asked of the
next fallback that accepts what the transcript carries (media), with the run's tools bound to it,
and the run stays on that model. Its provider plugin marks the rounds from then on (one cache
prefix rewrite). A `fatal` error never switches; the last fallback's failure fails the run; absent
or empty, the first failure fails the run. The spectator and billing see the answering model's id.

A RATE LIMIT is not a failure: when no other model is left to ask, the round waits (2–10 s at a time, up to
`RATE_LIMIT_WAIT_BUDGET_MS` a round) and is asked again (`helpers/busy.ts`, the patience `retryHelper.withRetry` gives
a single call). A stop or the deadline met while waiting ends the run there, `stopped` or `expired`, without a further
call. A caller therefore never repeats a run for a 429.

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

Specs: `agent-deadline.spec.ts`, `agent-idle.spec.ts`, `agent-results.spec.ts`, `agent-fallbacks.spec.ts`,
`agent-busy.spec.ts`, `pipeline-deadline.spec.ts` (the helper too).
