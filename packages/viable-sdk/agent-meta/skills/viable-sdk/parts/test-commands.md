---
name: test-commands
description: Tests and diagnostics on a developer's machine or another host's ports — one core for two hosts (./test-host), the local executor's check jobs (CheckJobStart/Status/Stop), the port blocks (the ports offset and the port plan), the test environment and the model a run reaches (scripted fake or the host's relay); the test stack itself is part test-stack.
metadata:
  purposes: test, ops
  mentions: makeCheckJobHelper, makeCheckJobSupervisor, makeTestStackSupervisor, TestHostPorts, test-host, CheckJobError, CHECK_JOB_MARKER, LocalPortOptions, checkReportHelper, targetPortsHelper, CheckJobStart, buildWeb
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-sdk — Check jobs, the shared core and port blocks

`makeLocalSlotExecutor(dir, { log?, ports?, tests? })` answers the six test commands with the shapes a
test-enabled publisher gives (`CheckJobAnswer`, `TestStackAnswer`, viable-common `testing/`). A bad
request is an ANSWER — `error` starting with a typed prefix (`CheckJobError`, `TestStackError`:
`<code>: <reason>`) — never a throw. Both helpers are rebuilt per call; their state outlives the call, so
it is held in a `TestRunRegistry` (keyed by the directory) and written beside their files for a later process.

## One core, two hosts: `@owlmeans/viable-sdk/test-host`

The check jobs and the test stack are ONE host-neutral core — `makeCheckJobSupervisor(dir, CheckJobPorts)`
and `makeTestStackSupervisor(dir, TestStackPorts)` — that a laptop's local executor and a slot's publisher
both run; a host supplies only what differs as ports and never copies the core.

- **`./test-host`** exports the core alone (with its consts, types, `createTestRunRegistry`,
  `makeDetachedRecordUtils`, `childEnvHelper`): node built-ins and viable-common only, no layout, shell
  or `import.meta`, so a host may BUNDLE it (the publisher does: its alpine image carries no SDK). The web server stays a port (`server()`, the host loads `./run` lazily).
- **Shared ports (`TestHostPorts`):** `registry` (the laptop's is the process-wide `testRunRegistry`, so
  the executor's Build refusal sees a stack another helper of the same directory started; the publisher
  keeps one per context), `integrity(what)`, `relay` (`offers`/`take`/optional `release`), `childEnv()`
  (what the host adds to the allow-list — the publisher's `BUN_OPTIONS`), `log` (`info`/`warn`: a message
  and fields, a failure as the `error` field; a host passes an `@owlmeans/log` logger),
  `terms` (the words: `this directory`/`executor`, `this slot`/`publisher`), `portOffset`, `keep`.
- **Stack ports:** `apps`, `buildServer`, `buildWeb(app, env, into)`, `apiDir`, `workerDir`, `apiEnv`,
  `workerEnv`, `valkeyEnv(stack, base)`, optional `iam` (a sign-in in place of the tree's own), `server`,
  `readyWindowMs`, `maxAgeMs`. **Job ports:** `apps`, `stacks` (`envOf`), `jobEnv(level)`,
  `preload({ level, dir, stack })`, optional `watchdog(kind, items)`, `identities`, `chromiumArgs`.
- **Local adapters:** `makeTestStackHelper(dir, { shell, ports?, tests?, log?, registry? })` and
  `makeCheckJobHelper(dir, { stack, ports?, tests?, log?, registry? })` keep their signatures; their ports
  are `makeLocalTestPorts` plus the layout, the shell and the tree's `.env`; their `log` is the host's line
  callback, and without one the lines go through `@owlmeans/log` pinned to stderr (SKILL § the executor).
- A fix to job or stack behaviour goes into the core; a host-specific need becomes a port
  (`executor-test-host.spec.ts` drives the core on fake ports).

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
  = `k × TARGET_PORT_BLOCK` (1000), kept across resumes. A port past `TARGET_PORT_MAX` (32 767) throws a
  `RangeError`: blocks 0–24 fit, clear of Linux's ephemeral range (32768–60999). The sdk's specs pin
  blocks 6, 7, 9 and 20–24.
- **Absent or `0` is byte-identical to a helper built without the option** — every environment key in
  the same order, every record and answer the same (`executor-ports.spec.ts`).
- Two blocks run the same command lines with the same argv markers, so `reclaimPort` kills only the
  process holding the LISTEN socket of its own port (core: the detached-child rules).

## Check jobs: `CheckJobStart`, `CheckJobStatus`, `CheckJobStop`

A job is a test level (`unit`, `integration`, `e2e`) or `diagnostics`; its id is `<kind>-<12 hex>`.

- **The executor composes every command; a target's own `test:*` scripts never run.** A level runs
  `bun test` with viable-common's `testCommandHelper.argv` — the one composition both executors share:
  the JUnit reporter and file, the preload, one `-t` pattern, the argv marker `--viable-check=<jobId>`,
  then the paths, every one `./`-prefixed (a bare `tests/unit` is a substring FILTER to bun and would also
  run any `<somewhere>/tests/unit/**`). The scope is `tests/<level>`, or `tests/<level>/<app>` when `app`
  names an app the tree serves (`layout.apps()`); `files` must normalize inside the scope
  (`relativeIn` + `inScope`). `names` and `criteria` (`<card>/<criterion>` refs, matching test names
  tagged `[AC:<card>/<criterion>]`) become one pattern (`testCommandHelper.namePattern`).
- **The preload** is the host's `preload({ level, dir, stack })` when it gives one (locally
  `tests.preload(level)`; the publisher wraps the kit's in a file that resets the stack's IAM grants
  before each test), else `@owlmeans/viable-test-kit/preload/<level>` resolved from the project's own
  dependencies.
- **Diagnostics** runs `bun run --viable-check=<jobId> viable:diag -- [--request <file>] --out
  .viable/diag/<jobId>.json` — the marker BEFORE the script name, where `bun run` ignores it; only what
  follows `--` reaches the script. A project without the script is `check-job:unavailable`; a run that
  wrote no output file is `check-job:failed`; the output file is the job's `reportRef`.
- **One test-level job per directory** — the levels share the test ports; diagnostics jobs run beside
  it. The guard reads this process's jobs AND every unanswered `.viable/tests/<jobId>/job.json` whose
  marker process is still alive, so a job a gone process started still holds the directory
  (`check-job:busy`).
- **Validation is the shared `testCommandHelper.checkStart`** (viable-common), never a local copy; the
  refusal and marker words (`CheckJobError`, `CHECK_JOB_*`, `DIAG_JOB_DIR`) are viable-common's too.
- **Detached, file-backed, deadline-bound.** The job runs in its own process group with no shell (a `-t`
  pattern reaches bun verbatim), killed at `deadlineAt` (`timedOut`) — clamped to the timer's range
  (2³¹−1 ms) and to the time of what it runs (`checkJobBoundHelper`: 15 min + 5 per test its files declare, or per app
  of a type check; a host's `watchdog` replaces it) — never to a fixed maximum per kind: a suite of 200 tests is not cut. A job
  whose deadline passed with no process watching (an orphan) is swept and answers `{ running: false, done: true, timedOut: true }`. When it ends the helper reaps the
  group (a server a test left running), writes the report and persists the final answer into the job's
  state file, which a status after a restart returns; a job that ended unwatched is `check-job:unknown`.
  Stop kills the group, sweeps the marker's processes and waits up to 5 s for the final answer.
- **Refusals:** `check-job:invalid` (bad kind, deadline, app, path, criteria or pattern; a unit job
  naming a stack) · `unknown` · `busy` · `refused` (the integrity gate, before every spawn) ·
  `unavailable` (no `tests/<level>/` folder, no script, no relay, a stack not ready) · `failed`.

Files: `.viable/tests/<jobId>/{junit.xml, output.log, report.json, job.json, artifacts/}`;
diagnostics `.viable/diag/<jobId>.{json, log, job.json}`. **A new job prunes its kind's folder** to the
newest `keep` runs (its own included; `TEST_RUN_KEEP` = 16 locally, the publisher's `VERIFY_RUN_KEEP`),
never a running one, before it starts.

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
`VIABLE_TEST_DB_SCHEMA` (`test_<level>`) on integration and e2e; `VIABLE_TEST_IDENTITIES` (the host's or the
stack's `identities`) on integration and e2e; `VIABLE_CHROMIUM_ARGS` (default `TEST_CHROMIUM_ARGS`) on e2e only; `VIABLE_TEST_STACK=1`
(`TEST_STACK_ON`) on an integration or e2e job run against a stack, absent without one.

- **The host's `jobEnv(level)` is passed explicitly**: locally `DATABASE_URL` and `VALKEY_URL` from the
  tree's root `.env` (`backendEnv()`) for integration and e2e, nothing for unit; in a slot its database
  URL and `PLAYWRIGHT_BROWSERS_PATH`. Bun's `.env` load never overrides a variable already set, and the
  stack's servers read the same values, so a reset or a seed reaches the stack's data. A job against a
  stack then gets the stack's queue store (`TestStackEnv.backend`: `VALKEY_URL` + `VALKEY_PREFIX`), so a
  job a test enqueues (`kit.jobs`) lands where the stack's worker consumes, and every variable of the
  stack's `env` outside `TEST_ENV_TABLE` as it is (the sign-in's reset, `VIABLE_TEST_IAM_RESET`).
- **The model.** With a `stackId`, the stack's endpoint (a job's `ai` must equal the stack's). Without
  one, `scripted` reaches the fake at `http://127.0.0.1:<plan.test.model>/v1` with the key
  `scripted-<jobId>`; `proxied` asks `tests.relay(jobId)` — no relay is `check-job:unavailable`.
- **`ai: 'proxied'` serves the e2e level only**: a unit or integration job asking for it, or naming a
  stack that runs it, is `check-job:invalid` — those levels run on the scripted fake.
- **A proxied job's own token dies with it.** A job that asked the relay itself (no stack) calls
  `tests.release(jobId)` once when it ends — finished, stopped or timed out — and when the integrity gate
  refuses it after the relay was asked, or when anything between the relay and the launch throws (the
  job never started); a failure is logged, never thrown.

The test stack those jobs run against, and what the hosting process hands over (`LocalTestOptions`): part
[test-stack](test-stack.md).
