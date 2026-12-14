---
name: test-commands
description: Tests, diagnostics and the hermetic test stack on a developer's machine — the local executor's check jobs (CheckJobStart/Status/Stop) and test stack (TestStackUp/Status/Down), the port blocks (the ports offset and the port plan), the test environment, the model a run reaches (scripted fake or the host's relay) and what the hosting process hands over (LocalTestOptions).
metadata:
  purposes: test, ops
  mentions: makeCheckJobHelper, makeTestStackHelper, CheckJobError, TestStackError, CHECK_JOB_MARKER, TEST_STACK_MARKER, LocalTestOptions, LocalPortOptions, LocalTestStackUpArgs, checkReportHelper, targetPortsHelper, CheckJobStart, TestStackUp, buildWeb
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-sdk — Check jobs and the test stack

`makeLocalSlotExecutor(dir, { log?, ports?, tests? })` answers the six test commands with the shapes a
test-enabled publisher gives (`CheckJobAnswer`, `TestStackAnswer`, viable-common `testing/`). A bad
request is an ANSWER — `error` starting with a typed prefix (`CheckJobError`, `TestStackError`:
`<code>: <reason>`) — never a throw. Both helpers are rebuilt per call; their state outlives the call, so
it is process-wide (keyed by the directory) and written beside their files for a later process.

## Port blocks: `ports` shifts every port by one offset

`LocalPortOptions.ports` is accepted by `makeLocalSlotExecutor`, `createLocalShellHelper(files,
subproject?, { ports })`, `makeTargetEnvHelper`, `makeRunStateHelper` and `makeLocalRunHelper`. Every port
comes from ONE plan, `targetPortsHelper.plan(offset)` (viable-common), each value plus the offset:

| Port | Offset 0 |
|---|---|
| api · worker · web · boot check | 3000 · 3003 · 5173 · 3100 |
| another app's api / web | `3000 + 10·index` / `5173 + index` (`targetPortsHelper.appPorts(plan, app)`) |
| test api (per app) · test worker · test web | `3200 + 10·index` · 3203 · 5473 (one web server for every app) |
| scripted fake model · IAM mock | 3300 · 3400 |

- A host running several targets on one machine gives each a block, `targetPortsHelper.blockOffset(k)`
  = `k × TARGET_PORT_BLOCK` (1000), kept across resumes. A port past 65 535 throws a `RangeError`.
- **Absent or `0` is byte-identical to a helper built without the option** — every environment key in
  the same order, every record and answer the same (`executor-ports.spec.ts`).
- Two blocks run the same command lines with the same argv markers, which is why `reclaimPort` kills
  only the process holding the LISTEN socket of its own port (core: the detached-child rules).

## Check jobs: `CheckJobStart`, `CheckJobStatus`, `CheckJobStop`

`makeCheckJobHelper(dir, { stack, ports?, tests?, log? })`. A job is a test level (`unit`,
`integration`, `e2e`) or `diagnostics`; its id is `<kind>-<12 hex>`.

- **The executor composes every command; a target's own `test:*` scripts never run.** A level runs
  `bun test` with viable-common's `testCommandHelper.argv` — the one composition both executors share:
  the JUnit reporter and file, the preload, one `-t` pattern, the argv marker `--viable-check=<jobId>`,
  then the paths, every one `./`-prefixed (a bare `tests/unit` is a substring FILTER to bun and would also
  run any `<somewhere>/tests/unit/**`). The scope is `tests/<level>`, or `tests/<level>/<app>` when `app`
  names an app the tree serves (`layout.apps()`); `files` must normalize inside the scope
  (`relativeIn` + `inScope`). `names` and `criteria` (`<card>/<criterion>` refs, matching test names
  tagged `[AC:<card>/<criterion>]`) become one pattern (`testCommandHelper.namePattern`).
- **The preload** is `tests.preload(level)` when the host gives one, else
  `@owlmeans/viable-test-kit/preload/<level>` resolved from the project's own dependencies.
- **Diagnostics** runs `bun run --viable-check=<jobId> viable:diag -- [--request <file>] --out
  .viable/diag/<jobId>.json` — the marker BEFORE the script name, where `bun run` ignores it; only what
  follows `--` reaches the script. A project without the script is `check-job:unavailable`; a run that
  wrote no output file is `check-job:failed`; the output file is the job's `reportRef`.
- **One test-level job per directory** — the levels share the test ports; diagnostics jobs run beside
  it. The guard reads this process's jobs AND every unanswered `.viable/tests/<jobId>/job.json` whose
  marker process is still alive, so a job a gone process started still holds the directory
  (`check-job:busy`).
- **Detached, file-backed, deadline-bound.** The job runs in its own process group with no shell (a `-t`
  pattern reaches bun verbatim), killed at `deadlineAt` (`timedOut`). When it ends the helper reaps the
  group (a server a test left running), writes the report and persists the final answer into the job's
  state file, which a status after a restart returns; a job that ended unwatched is `check-job:unknown`.
  Stop kills the group, sweeps the marker's processes and waits up to 5 s for the final answer.
- **Refusals:** `check-job:invalid` (bad kind, deadline, app, path, criteria or pattern; a unit job
  naming a stack) · `unknown` · `busy` · `refused` (the integrity gate, before every spawn) ·
  `unavailable` (no `tests/<level>/` folder, no script, no relay, a stack not ready) · `failed`.

Files: `.viable/tests/<jobId>/{junit.xml, output.log, report.json, job.json, artifacts/}`;
diagnostics `.viable/diag/<jobId>.{json, log, job.json}`.

### The report: Bun's JUnit file plus the exit code and the log

`checkReportHelper` is viable-common's `createTestReportHelper` with this machine's paths. Bun's JUnit
output OMITS a file that fails to load, so the exit code and the log complete it:

- a file missing from the JUnit report with an error in the log → a `load` case, `setupError`, run `error`;
- an error between the tests of a loaded file → an `unhandled` case, run `failed`;
- **a failing exit with every case passed** (a preload, a hook outside every test, a taken port) → a
  synthetic `run` case, `setupError`, run `error` — never `failed`, so no repair of the app starts for
  a setup problem; a `-t` that matches nothing exits 1 and lands here too;
- stopped → `stopped`; past the deadline → `error` with the deadline named in `setupError`.

The answer carries the bounded `summary` (`reportBoundHelper.summary`), `reportRef`, `exitCode` and a
`logTail` (≤ `TEST_LOG_TAIL_BYTES`); the full report stays a file. Sidecar artifacts attach to their
case by name and file; escaping paths are dropped.

### The environment a test process gets

`childEnvHelper.compose(extra)` (core: the child-environment rule), then every `TEST_ENV_TABLE` variable
removed and set again only for the levels that receive it: `VIABLE_MODEL_URL` / `VIABLE_MODEL_KEY` and
`VIABLE_TEST_ARTIFACTS` on every level; `VIABLE_TEST_APPS`, `VIABLE_TEST_PROBE_TICKET` and
`VIABLE_TEST_DB_SCHEMA` (`test_<level>`) on integration and e2e; `VIABLE_TEST_IDENTITIES` (the host's
`identities`) and `VIABLE_CHROMIUM_ARGS` (default `TEST_CHROMIUM_ARGS`) on e2e only; `VIABLE_TEST_STACK=1`
(`TEST_STACK_ON`) on an integration or e2e job run against a stack, absent without one.

- **`DATABASE_URL` and `VALKEY_URL` are passed explicitly** to integration and e2e jobs: the tree's own
  root `.env` values (`backendEnv()`). Bun's `.env` load never overrides a variable already set, and the
  stack's servers read the same values, so a reset or a seed reaches the stack's data. A job against a
  stack also gets the stack's `VALKEY_PREFIX` (`TestStackEnv.backend`), so a job a test enqueues
  (`kit.jobs`) lands where the stack's worker consumes. A unit job gets none of them.
- **The model.** With a `stackId`, the stack's endpoint (a job's `ai` must equal the stack's). Without
  one, `scripted` reaches the fake at `http://127.0.0.1:<plan.test.model>/v1` with the key
  `scripted-<jobId>`; `proxied` asks `tests.relay(jobId)` — no relay is `check-job:unavailable`.
- **`ai: 'proxied'` serves the e2e level only**: a unit or integration job asking for it, or naming a
  stack that runs it, is `check-job:invalid` — those levels run on the scripted fake.
- **A proxied job's own token dies with it.** A job that asked the relay itself (no stack) calls
  `tests.release(jobId)` once when it ends — finished, stopped or timed out — and when the integrity gate
  refuses it after the relay was asked; a failure is logged, never thrown.

## The test stack: `TestStackUp`, `TestStackStatus`, `TestStackDown`

`makeTestStackHelper(dir, { shell, ports?, tests?, log? })`. `LocalTestStackUpArgs` is the wire body
plus an optional `level`: scripted stacks default to `integration`, proxied ones to `e2e`; a unit level
is refused and a proxied stack serves e2e only. `apps` defaults to every app of the tree. `app` names the
app a run is about: it comes up with the others (added to `apps` when they leave it out) and is listed
FIRST in the stack's apps — the app a test that names none reaches (the kit's `env.app()`); an unknown
`app` is `test-stack:invalid`. Every app keeps its own test port and mount whatever the order.

- **Up validates, answers at once** (`{ started: true, ready: false }`) and brings the stack up in the
  background, reusing what the preview already trusts:
  1. the regular Build (the shell's own job);
  2. each chosen app's browser bundle rebuilt for the stack's web port (`shell.buildWeb(app, {
     FRONTEND_PORT, BACKEND_PORT })` — the bundle bakes its backend port at build time) and moved to
     `.viable/stacks/<stackId>/web/<app>/`; the preview's `dist` is parked and put back untouched;
  3. a probe ticket (`{ secret, expiresAt }`, mode 0600) in the stack's own `TMPDIR`;
  4. every chosen app's api on its test api port and the worker on the test worker port, each
     `bun dist/index.js --viable-test=<stackId>:<part>` with the allow-list, `backendEnv(app)`,
     `DATABASE_SCHEMA=test_<level>`, `VALKEY_PREFIX=<runId or stackId>:<level>:`,
     `HTTP_ERROR_EXPOSURE=development` (the probe identity), `TMPDIR`, the ports, the model variables
     and the stack marker `VIABLE_TEST_STACK=1` — what an application reads to stay inside the stack (a
     bot connection on the mock transport rather than the platform's);
  5. one `createLocalServer` on the test web port, routing by mount — one app of a split project under a
     mount of its own is routed by its mount as well.
  It is `ready` when every process's health answers ready for its boot id within `readyWindowMs`
  (default `TEST_STACK_READY_WINDOW`, 120 s).
- **A port must be free or reclaimed** from a process carrying `dist/index.js` and `--viable-test=` that
  holds its listening socket; a port any other process holds fails the stack.
- **One stack per directory** — `building`, `starting`, `ready`, or still winding down is
  `test-stack:busy`.
- **Fail tears down first, then reports** `test-stack:failed: <reason>` — a build, a missing build
  output, a process that exited (with its log's tail), a terminal health answer, the ready window — so a
  caller reading the error finds every process gone and the directory free.
- **Status** fails a ready stack whose process exited; a live phase a gone process recorded is
  `test-stack:unknown`. **Down** is idempotent: it cancels a bring-up, kills every process, closes the
  server, removes the ticket, sweeps the marker; `up` stays refused until the bring-up winds down.
- **What a job against a READY stack receives** (`envOf`): the model URL and key, `VIABLE_TEST_APPS`
  (each app's `{ name, webUrl, apiUrl }` as JSON, the lead `app` first), the probe ticket's path, the
  scratch schema and the stack marker in `env`; the stack's `VALKEY_PREFIX` in `backend`.
- **Proxied:** the model comes from `tests.relay(stackId)` (none offered → `test-stack:unavailable`) and
  the token dies with the stack — `tests.release(stackId)` once, at down or at failure.

## `LocalTestOptions` — what the hosting process hands over

| Member | Meaning |
|---|---|
| `preload(level)` | the module a level's `bun test` preloads (default the test kit's) |
| `relay(scope)` | the per-run model relay a proxied stack or job reaches; scope = the stack or job id |
| `release(scope)` | gives back the relay token of `scope` — at a proxied job's end, a proxied stack's down or failure |
| `identities` | the file of the personas' sign-in identities (the IAM mock's), handed to e2e runs |
| `chromiumArgs` | the Chromium flags of e2e runs (default `TEST_CHROMIUM_ARGS`) |
| `runId` | the run a stack's key prefix names (default the stack id) |
| `readyWindowMs` | how long a stack may take to answer ready (default 120 s) |

Without them a scripted run works and a proxied one is unavailable.

Specs: `executor-check-jobs`, `executor-test-stack`, `check-report`, `executor-ports`,
`executor-child-env` (`tests/*.spec.ts`).
