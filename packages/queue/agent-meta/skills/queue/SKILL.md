---
name: queue
description: How to use @owlmeans/queue — protocol-object enqueue/wait, job queues as resources, QUEUE declarations, producer/consumer split, single-flight job ids, recurring schedules, lifecycle hooks, and processor rules. Auto-invoked when importing queue types, declaring a job protocol, or declaring a schedule.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/queue

**Layer:** Infra
**Install:** `"@owlmeans/queue": "^0.2.7-alpha.0"` in `dependencies`

Backend transport contracts only. It carries no broker code — a driver package
(`@owlmeans/redis-queue`) implements them. Depend on this one from a shared backend package;
generic common and frontend packages must not import it. Depend on the driver only where the
application wires itself up.

## The one idea

A queued call is an immutable entrypoint protocol whose route names `QUEUE_PROTOCOL`.
Ordinary calls use `ctx.entrypoint(protocol).call(request)`. Code that needs broker options or a
job handle uses `queueProtocolOf(ctx).enqueue(protocol, request, options)` and
`queueProtocolOf(ctx).waitFor(protocol, job)`. Both derive queue and job name from the protocol object and
preserve its exact request/reply pair; raw strings and non-queue declarations are rejected.

That is what makes it worth having: moving a service-to-service call onto the broker is a change
to a declaration, not to the places that call it, and the broker holds the work across a restart of
either side — which an in-process call cannot.

## Declaring

Queues and the jobs they accept live in the SHARED backend package, so producers and consumers
read one list:

```typescript
declareQueue(cfg, AGENT_WORK, [story.develop.alias], {
  worker: { concurrency: 3, lockDuration: 60_000 }
})
```

The job list is enforced, not documentation: enqueueing a name the queue does not declare throws
`UnknownJobName` instead of parking a job nothing can ever process. Re-declaring a name replaces,
so a helper that runs once per composed app is safe to call twice.

Which queues a process CONSUMES is separate, and lives in that process's own config:

```typescript
listenQueues(cfg, AGENT_WORK, AGENT_OPS)   // absent ⇒ producer only
```

Keep them apart. A declaration is an address; `listen` is a deployment fact. If a worker bound
whatever it could serve, every deployment of the same binary would consume everything it imports.

A queued entrypoint is an immutable protocol with `job()` in place of `backend()`:

```typescript
protocol(
  route(agent.story.develop, '/:id/develop',
    job({ parent: agent.story.base, service: AGENT, queue: AGENT_WORK, timeout: 30_000 })),
  contract.request({ params: typed<StoryParams>(StoryParamsSchema) }, typed()),
)
```

Import `job`, `QUEUE_PROTOCOL` and `queueRouteHelper` (`isQueueRoute`, `queueRouteOptions`) from
`@owlmeans/queue`.
The generic route package deliberately knows none of the queue option shape.

The alias appears in `declareQueue(...jobs)` only because the broker is a string-keyed adapter.
Application producers and handlers keep the protocol object.

When an admission record owns single flight, select the job id atomically first, then enqueue it:

```typescript
const queue = queueProtocolOf(context)
const queued = await queue.enqueue(tokenBalance.reconcile, {
  body: { projectionId },
}, { id: claimId, delay: 250, attempts: 3, backoff: { type: 'exponential', delay: 250 } })
const result = await queue.waitFor(tokenBalance.reconcile, queued)
```

Per-call `id`, delay, attempts, backoff and retention belong here; putting them into an alias-based
helper forfeits protocol inference. `queueBridgeHelper.queueJobOf(request)` exposes `{ id, name,
queue, attempt }` to the rare protocol handler that must compare a broker job with its persisted claim.
Every request the bridge rebuilds from a job also carries `request.delivery` = `{ id: '<queue>:<job
id>', attempt, enqueuedAt?, maxAge? }` (`RequestDelivery`, `@owlmeans/entrypoint`): set in-process
only — the envelope cannot supply it, HTTP never carries it — and what `GUARD_ED25519` binds the
signed request's nonce to, so the broker's own redelivery of the same job (a stall, a retry) is not a
replay, and judges its signature at (`enqueuedAt`, from `JobContext.enqueuedAt`) the enqueue within
the queue's window (`maxAge` = `envelopeTtl` × 1000) (`auth-common`).

`reply: false` makes it fire-and-forget: the call resolves `Accepted` with `{ id, queue }` as soon
as the BROKER has accepted the enqueue — before any worker has picked the job up, so the resolution
says the job exists and nothing about it having started. That is what a long pipeline wants; watch
the job by its id for anything further. The default is to wait for the value, for
`req.timeout ?? route.timeout ?? DEFAULT_JOB_TIMEOUT` (60 s).

## Global concurrency

`QueueDeclaration.globalConcurrency` and `declareQueue`'s options accept a positive integer.
`worker.concurrency` is a per-worker limit; `globalConcurrency` is the broker-wide ceiling across
all replicas consuming that queue. Declare both when a workload must have a global capacity bound.
Every consumer must use the same declaration; leaving the option absent does not remove a ceiling
already stored in the broker.

## Jobs are records

`ctx.jobs<D, R>(queue)` returns a `QueueResource<D, R>` — a `Resource<JobRecord<D, R>>` plus
pub/sub. So inspecting a queue is the resource contract you already know: `create` enqueues,
`get`/`load`/`list`/`count` inspect, `delete`/`take` cancel, `purge` bulk-cancels. Only what the
base contract cannot express is added: `wait(id, { timeout })`, `flow(root)`, `counts()`, and
`close()` for the connections a producer that waited holds.

Called with no queue name it answers the SOLE declared queue and throws `UnknownQueue` once there
are two — an application that grows a second queue is told to name one rather than quietly served
the wrong backlog. A queue nothing declared throws the same error at the call site.

Give `JobOptions.id` a value derived from what the job is ABOUT (`develop:<storyId>`) and a
duplicate enqueue becomes a no-op returning the job already there — no `RecordExists`. That is
what makes an admission step safe to retry.

## Writing a processor

```typescript
const worker = context.service<QueueWorkerService>(DEFAULT_ALIAS)

worker.process(AGENT_WORK, 'agent:story:code', async job => {
  for (const screen of screens) {
    await job.touch()        // ← not optional
    await develop(screen)
  }
  return { ok: true }
})
```

Registering against a queue this process does not `listen` to throws `QueueNotListening` — the
question is a deployment one, so it is answered at wiring time rather than when a job arrives.

Three rules, each of which has a failure mode attached:

- **`touch()` in every long loop.** The broker judges liveness by the lock. Silence for longer
  than `lockDuration` is indistinguishable from a dead worker, so the job is handed to someone
  else while this one is still working — you get two runs, not one. `progress(value)` reports
  without renewing, and the value must be JSON-carryable.
- **Children report, parents decide.** A child returns `{ ok: false, error }` for a DOMAIN
  failure; it does not throw. Throwing means "infrastructure broke, retry me". A child that
  exhausts its attempts does not fail its parent: the parent runs and reads `children()` /
  `failedChildren()` — both keyed by bare job id — and decides. Give the children of a flow that
  spans queues distinct ids, because that re-keying collapses two ids that are equal across queues.
- **Retries default to one attempt** (`DEFAULT_ATTEMPTS`). These jobs mostly talk to a model, and
  a blind retry re-spends the tokens that just failed. Raise `attempts` per queue only where jobs
  are cheap and idempotent.

`job.signal` is the queue's abort signal, and it is NOT an interrupt. The driver stops by closing
every worker first — which waits for the jobs in flight to return — and aborts only afterwards, so
a processor cannot bail out on it and does not need to. An orderly stop drains; an outright kill is
covered by the rule below.

## Being restartable

A worker can die mid-job; the lock expires and the step re-runs. So a processor has to be safe to
run twice — skip work already recorded, delete the rows a previous attempt created, or accept
regenerating over a baseline. Decide this per job and say so in a comment; there is no way to make
it automatic.

## Recurring jobs

A recurring sweep is a SCHEDULE on a queue, run by a registered processor:

```typescript
declareQueue(cfg, APP_MAINTENANCE, ['app:maintenance:reconcile'], {
  worker: { concurrency: 1, lockDuration: 60_000 }
})
declareSchedule(cfg, {
  id: 'app-nightly-reconcile', queue: APP_MAINTENANCE, name: 'app:maintenance:reconcile',
  pattern: '17 3 * * *', tz: 'UTC', data: {},
})
```

- **Declare it in the shared package, after its queue.** `declareSchedule` runs
  `queueConfigOf(cfg).assertSchedule` first: the queue must be declared (`UnknownQueue`) and must
  accept the job name (`UnknownJobName`), exactly one of `every` (a positive integer of
  milliseconds) and `pattern` (cron), `tz` and `immediately` only with a pattern, never
  `immediately` with `startDate`, and `opts.id` / `opts.delay` refused — the broker names and places every run
  (`ScheduleMisdeclared`, message `<id>:<reason>`). Re-declaring an id replaces it.
- **The id is the identity.** Changing any other field updates the schedule in place; renaming the
  id is one schedule removed and another created.
- **Every process that listens to the queue reconciles it at worker start** — the driver creates
  and updates what is declared and removes the schedules it owns that are not. Two listeners of one
  queue must therefore load the same schedule list, which is why it lives in the shared package.
  A producer creates nothing.
- **A scheduled run is a processor job, never a guarded entrypoint.** Nobody's credentials travel
  with it. `job.scheduled` carries the schedule id; it is absent on a job enqueued any other way.
- **It needs a consumer.** The broker produces the next run when the previous one starts
  processing, so a schedule on a queue nothing consumes stops producing.
- **The processor obeys every rule above** — `touch()` through the sweep, and safe to run twice,
  because a restart mid-sweep re-runs it from the start.

`queueConfigOf(cfg).schedulesOf(queue?)` reads the declarations back; `.assertSchedules()` checks
all of them, including one written into `cfg.queue.schedules` directly, and refuses a duplicate id.
Which recurring work belongs on a schedule at all is `scheduled-jobs`.

## A queued call is still a guarded call

`entrypointJobsOf(ctx).handle(job)` rebuilds the request from the envelope and runs the entrypoint as the HTTP boundary
would: the declared guards are tried in order, the first that matches authorizes, the entity is
attached, and only then does the handler run. A queued entrypoint with guards therefore needs the
producer's credentials on the envelope's `headers`, and an unauthorized job answers
`AuthorizationError`. An alias this process does not serve answers `JobNotServed` — the job was
taken by a worker that has no handler for it.

Set `cfg.queue.envelopeTtl` (seconds) to bound how long a job envelope stays acceptable. The age is
measured from the envelope's `enqueuedAt` — when the PRODUCER enqueued it, not when a worker picked
it up — so a captured envelope stops being replayable, and so does a job that sat behind a backlog
longer than the window: it answers `EnvelopeExpired` at pickup rather than running late. Size the
window against the longest backlog you are willing to let run, and leave `envelopeTtl` unset — the
default — for a queue whose jobs may legitimately wait. The same window bounds a SIGNED job: with
`envelopeTtl` set, `request.delivery` carries `maxAge` (the window, ms) beside `enqueuedAt` (the
broker's own stamp, never the envelope's), and `GUARD_ED25519` judges the signature at the enqueue
and admits the job until the window passes; unset, a signed job must be picked up within the
signature's 60 seconds.

## Errors cross the hop as classes

A refusal the caller must recognise — `ContentRefused`, `AgentLocked` — is marshalled into the
reply and rebuilt on the producer side as its own class, so `catch (e) { if (e instanceof ...) }`
keeps working across the broker. Only broker- and connection-level faults propagate as throws,
because those are the only ones a retry can fix. The DRIVER records a reply carrying `error` as a
FAILED job that is never retried (`redis-queue`: an `UnrecoverableError` with the marshalled refusal
as its reason, which `wait` rebuilds) — never as a completed job with an error inside, which no
hook, listing or person reads as a failure; `onJobDead` fires for it like for any dead job.

## What runs where

`queueWorkerMiddleware()` starts the worker at the **Ready** stage — processors register while the
application wires up, and binding earlier would take jobs the process cannot yet run. A process
that listens to nothing registers no worker and pays nothing.

`canServeModule` in `@owlmeans/server-api/utils` excludes QUEUE routes, the same way it excludes
sockets: the worker takes those jobs off the broker, and mounting them on the HTTP server too would
answer every call twice. `entrypointJobsOf(ctx).served()` is the mirror image — the entrypoints
this process both serves and listens to, grouped by queue, which is what a driver binds.

## Key exports

| Export | Description |
|--------|-------------|
| `queueProtocolOf(ctx)` — `enqueue` / `waitFor` | Typed protocol-object enqueue and result wait; validates protocol kind and queue configuration. |
| `queueBridgeHelper.queueJobOf(request)` / `QueueJobMeta` | Explicit broker identity boundary for a protocol handler, including `touch()` for long work. |
| `declareQueue` / `listenQueues` | Configuration — what exists, and what this process consumes |
| `declareSchedule`; `queueConfigOf(cfg)` — `schedulesOf` / `assertSchedule` / `assertSchedules` | Recurring jobs — declare, read back, check |
| `queueConfigOf(cfg)` — `queueOf` / `queueOfJob` / `isListening` | Reading it back; `queueOf` throws `UnknownQueue` |
| `QueueConfig` / `QueueDeclaration` / `QueueWorkerOptions` / `JobOptions` / `ScheduleDeclaration` | The configuration shapes |
| `QueueResource<D, R>` | A queue addressed as a resource, plus `wait` / `flow` / `counts` / `close` |
| `JobRecord<D, R>` / `JobState` / `isSettled` / `JobEvent` / `JobEventType` | The record shape and lifecycle |
| `FlowSpec<D>` | A graph node — `name`, optional `queue`, `data`, `opts`, `children` |
| `QueueWorkerService` | `process(queue, name, fn)`, `start`, `stop`, `listening`, `hooks` |
| `JobContext<D>` | What a processor gets: `id`, `name`, `queue`, `attempt` (deliveries started, this one included), `stalls?` (times the broker took it back from a worker that stopped renewing it), `enqueuedAt?` (the broker's own enqueue stamp, ms), `data`, `signal`, `scheduled?`, `touch`, `progress`, `children`, `failedChildren` |
| `QueueHooks` | `wrapHandler`, `onJobResult`, `onJobStalled`, `onJobDead` — the compensation seam |
| `QueueAppend` | The `ctx.jobs(queue?)` mixin a driver installs; `QueueDriver` is what a driver supplies |
| `appendQueueTransport` / `makeQueueTransport` | Binds the QUEUE protocol so `call()` routes through the broker |
| `queueWorkerMiddleware` | Starts the worker at Ready stage |
| `entrypointJobsOf(ctx)` — `handle` / `served` / `processor` | The bridge a driver dispatches through |
| `queueBridgeHelper` — `requestOf` / `assertFresh`; `JobEnvelope` / `JobReply` | The envelope, and rebuilding a request from it (with `delivery` when a job is given) |
| Errors | `QueueError`, `QueueTimeout`, `UnknownJob`, `UnknownJobName`, `UnknownQueue`, `QueueNotListening`, `JobNotServed`, `EnvelopeExpired`, `ScheduleMisdeclared` |
| Constants | `DEFAULT_ALIAS` (`queue`), `DEFAULT_JOB_TIMEOUT` (60 000 ms), `DEFAULT_ATTEMPTS` (1) |

## Depends On

- `@owlmeans/context` — service registration and the middleware stage
- `@owlmeans/entrypoint` — the transport seam and the served-entrypoint dispatch
- `@owlmeans/route` — the generic declaration model that `QUEUE_PROTOCOL` and `job()` extend
- `@owlmeans/resource` — the `Resource` contract jobs are read through
- `@owlmeans/auth` / `@owlmeans/auth-common` — guarding a queued call and attaching its entity
- `@owlmeans/error` — marshalling a refusal across the hop

## Related

- `redis-queue` — the BullMQ driver; how schedules are reconciled; integration tests live there
- `scheduled-jobs` — when recurring work is a schedule, and how to write the sweep it runs
- `server-job` / `client-job` — exposing a queue's jobs to an application's UI (list, cancel,
  progress over a socket), without touching the contracts here
- `entrypoint` — protocol declarations, bindings, and the transport lookup
- `resource` — the criteria and paging semantics `list` follows
