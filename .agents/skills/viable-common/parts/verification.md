---
name: verification
description: "The verification contract every executor shares — test levels and check jobs, the hermetic test stack and browser sessions (slot shell commands, runtime capabilities, deadlines), the provider-neutral test environment, the report readers (testReportHelper, testCommandHelper, junitHelper, reportBoundHelper) and the report status rule, criteria tags (criteriaTagHelper), test identities and the artifacts sidecar, the target port plan (targetPortsHelper) and the target's test tree with its reference and diagnostics-script rules (targetTestTreeHelper)."
metadata:
  purposes: test, ops, agent
  mentions: testReportHelper, TEST_STACK_ON, testCommandHelper, checkJobAnswerHelper, junitHelper, reportBoundHelper, criteriaTagHelper, targetPortsHelper, targetTestTreeHelper, TestLevel, CheckJobKind, CheckJobStartArgs, CheckJobAnswer, TestRunReport, TestRunSummary, TestEnv, TEST_ENV_TABLE, TestStackUpArgs, BrowserOpenArgs, BROWSER_SESSION_LIMITS, TestIdentity, TestArtifactsSidecar, TargetPortPlan, TARGET_PORT_BLOCK, TargetTestKind, TARGET_TEST_KIT_PACKAGE, TARGET_DIAG_SCRIPT, IntegrityRule
---

# @owlmeans/viable-common — Verification

A target's tests run on three hosts — the publisher inside a slot, `@owlmeans/viable-sdk`'s local
executor on a laptop, the library's isolated host — and each composes the command, reads the
result and bounds the report through the SAME pure helpers declared here (`src/testing/` in the
barrel; the commands and the port plan in `./slot`; the test tree in `./integrity`), so a run reads
the same whichever host ran it.

## Levels, check jobs and the test environment

- **`TestLevel`** (`unit`, `integration`, `e2e`; `TEST_LEVELS` in the order a card verifies them) is
  a folder under `tests/` and the preload the executor passes. **`CheckJobKind`** is a level or
  `diagnostics` (the target's `viable:diag` script); each kind's word is its level's.
- **`CheckJobStartArgs`** `{ kind, app?, files?, names?, criteria?, stackId?, ai?, baseline?,
  deadlineAt, request? }` → **`CheckJobAnswer`** `{ jobId, started?, running, done?, exitCode?,
  timedOut?, summary?, reportRef?, logTail?, error? }`. The executor composes `bun test --reporter=junit
  … ./tests/<level>[/<app>]` itself (diagnostics: `bun run viable:diag` with `request`, a
  `.viable/diag/<id>.request.json`), so a tampered script never runs. `deadlineAt` (epoch ms) bounds
  the job; the command deadlines below bound only its start, status and stop. `criteria` selects by
  tag (below); `baseline` asks for a run on the tree before the change.
- **`testCommandHelper.checkStart(args, { apps, idOf, now? })`** reads a start once for every executor:
  a `CheckJobStartRefusal { jobId, error: CheckJobError.Invalid, reason }` (no arguments, an unknown
  kind, a missing or passed deadline, an unknown `ai`, `proxied` off e2e, an app the tree does not
  serve, `files` not a list or outside the scope, empty names, a malformed criteria ref or pattern, a
  stack on a unit or diagnostics job, a request outside the project) or a `CheckJobStartPlan` (the
  normalized kind, level, scope, files, pattern, request, stack). The executor launches the plan; it
  never re-validates. The executors' shared wire words live here too: `CheckJobError`,
  `TestStackError`, `CHECK_JOB_MARKER` / `CHECK_JOB_DIR` / `DIAG_JOB_DIR` / `CHECK_JOB_FILES`,
  `TEST_STACK_MARKER` / `TEST_STACK_DIR`; each executor keeps its own stack file map.
- **A refusal is text, read once.** Every executor answers a refused check-job, test-stack or browser
  command with `error` = `<domain>:<code>: <reason>` (`${CheckJobError.Busy}: …`); the codes are
  shared across domains. A caller reads it only with `checkJobAnswerHelper.parse(error)` →
  `{ domain, code, reason } | null` and keys its own mapping by `checkJobAnswerHelper.codeOf(CheckJobError.X)`
  — never a regex of its own.
- **`TestAiMode`**: `scripted` (the fake model) or `proxied` (the per-run relay of a dev preview).
- **`TestEnv`** — the names a test process receives, provider-neutral; **`TEST_ENV_TABLE`** says which
  levels get each: `VIABLE_MODEL_URL` / `VIABLE_MODEL_KEY` (the fake or the relay and its per-run
  token, never a provider key) and `VIABLE_TEST_ARTIFACTS` for every level; `VIABLE_TEST_APPS` (the
  stack's apps as JSON), `VIABLE_TEST_PROBE_TICKET` and `VIABLE_TEST_DB_SCHEMA` (`test_<level>`, reset
  by the kit) for integration and e2e; `VIABLE_TEST_IDENTITIES` (the test IAM's sign-in identities — the
  browser's sign-in and `kit.api.signedIn`) for integration and e2e; `VIABLE_CHROMIUM_ARGS` for e2e;
  `VIABLE_TEST_STACK` (`TestEnv.Stack`, value `TEST_STACK_ON` = `'1'`) on every process a test stack
  starts and on a job run against one (integration, e2e) — the marker an application reads to take its
  test-stack path (a bot connection on the mock transport), absent everywhere else.
- Constants: `TEST_REPORT_BOUNDS` (4 KB per message, 500 cases), `TEST_TRUNCATION_MARK`,
  `TEST_LOG_TAIL_BYTES` (4 KB), `TEST_REPORT_CASE_NAMES` (the synthetic cases), `TEST_PROBE_TICKET_FILE`
  (`viable-probe.json` in the test api's `TMPDIR`), `BROWSER_SESSION_LIMITS` (2 sessions, 5 min idle,
  30 min in all, 30 s per wait).
- What the target's test kit (`@owlmeans/viable-test-kit`, connect) and the platform's IAM mock
  (`@owlmeans/test-iam`, internal) must agree on, defined here once and imported by both:
  `TEST_IAM_PERSONA_COOKIE` (`'test-iam-persona'`, the cookie that signs a browser in without the
  picker), `TEST_OWNER_PERSONA` (`'owner'`, the owner the kit derives and the mock makes owner),
  `TEST_DISPATCHER_PATH` (`'/dispatcher'`, the sign-in screen and the OIDC callback), the dispatcher's
  selectors (`TEST_LOGIN_METHOD_SELECTOR`, `TEST_LOGIN_TERMS_SELECTOR`, `TEST_REQUIRE_AUTH_SELECTOR`,
  `TEST_MARKETING_CONSENT_SELECTOR` — also what viable-browser-session's dispatcher sign-in presses),
  `ADMIN_PERMISSION` (the owner marker) and the `TestIdentity` / `TestIdentityCookie` shape of the
  `VIABLE_TEST_IDENTITIES` file. Neither package carries its own copy.

## The slot commands and their capabilities

| Command (`SlotShellCommand`) | Body → answer | Executor deadline / caller timeout |
|---|---|---|
| `CheckJobStart` · `CheckJobStatus` · `CheckJobStop` | `CheckJobStartArgs` / `CheckJobRef` → `CheckJobAnswer` | 30 s / 45 s · 10 s / 15 s · 30 s / 45 s |
| `TestStackUp` · `TestStackStatus` · `TestStackDown` | `TestStackUpArgs { ai, apps?, app?, web? }` (`app`: that app comes up with the others, listed first; `web: false`: a stack no browser opens — its browser bundles are not built; absent, they are) / `TestStackRef` → `TestStackAnswer { stackId, started?, ready, stack?, error? }` | 30 s / 45 s · 10 s / 15 s · 30 s / 45 s |
| `BrowserOpen` · `BrowserAct` · `BrowserClose` | `BrowserOpenArgs { stackId, app?, persona?, viewport? }` / `BrowserActArgs { session, action, args? }` / `BrowserSessionRef` → `BrowserAnswer { session, ok, result?, error? }` | 60 s / 100 s · 45 s / 85 s · 15 s / 25 s |

- A test stack (`TestStack { stackId, ai, apps: [{ name, webUrl, apiUrl }] }`) is every app's api and
  worker on the run's test ports, a scratch schema, its own key prefix and the fake model or the
  relay — never routed publicly. `BrowserAct`'s action set is the browser session module's
  (`@owlmeans/test-ui`, `/testing-ui`); this package carries only the envelope.
- **`SlotRuntimeCapability.Tests` / `.Browser` / `.Diagnostics` / `.Uploads`** (its browser sessions offer files)
  are reported only by a runtime that implements them: `SLOT_RUNTIME_CAPABILITIES` (what a runtime of this version reports) does not list
  them, so a publisher reporting that list never claims a command it cannot answer. A caller checks
  `RuntimeInfo` first; an older runtime answers `Unknown command`; every one is refused in
  production mode. The commands are in the slot payload schema with their deadlines.

## Reading a run — one rule for every executor

- **`testCommandHelper`** — `scope(level, app?)` (`tests/<level>[/<app>]`), `relativeIn(file)`
  (normalized project-relative, `null` for empty, absolute or escaping), `inScope`, `namePattern(names,
  criteria)` (one `-t` pattern, `null` for neither; a malformed criteria ref throws), `argv(input)` —
  reporter, preload, one test's time limit, pattern, marker and every path `./`-prefixed: a bare
  `tests/unit` is a substring FILTER to bun and would run any `<somewhere>/tests/unit/**` too. The limit
  is the level's (`TEST_CASE_TIMEOUT_MS`: integration and e2e 60 s, a unit test bun's own 5 s): a level
  over a running stack must outlast the kit's waits, so a failure says what was waited for and not
  "timed out".
- **`junitHelper.parse(xml)`** never throws: a fault is `malformed` and the cases before it are kept;
  the suite path comes from bun's nesting; a repeated case gets `#<n>`; a character reference naming no
  character (past U+10FFFF, a surrogate, too large to count) stays as written. A file that fails to load is
  absent from bun's JUnit output, and a run whose only file failed writes none.
- **`testReportHelper.compose(input)`** → `TestRunReport` (`createTestReportHelper({ relativeTo })`
  for another path resolution). Every "Unhandled error between tests" block of the log becomes a
  synthetic `error` case — `(file failed to load)` for a file missing from the JUnit output,
  `(unhandled error between tests)` for one that loaded — and artifacts are attached from the sidecar.
  A block is placed under its header file when that file reported cases, else under the longest
  reported file its text names (a lost or misread header), else under its header; a block naming no
  file is a load error only when no case was reported.
  **The status rule**, in order:
  1. `stopped` when stopped;
  2. `error` when the job passed its deadline, a file failed to load, no case reported and the exit
     failed, or the exit failed while every case passed — `setupError` says why and a synthetic
     `(run failed)` case names it: a setup or environment problem (a preload, a hook outside every
     test, a taken port), never a case for an app repair;
  3. `failed` when a case failed (the synthetic between-tests cases included);
  4. `error` for any other failing exit; else `passed`.

  A reader treats `error` as the run's setup or the method being unavailable, never as an app failure.
- **`reportBoundHelper`** — `message(text, bytes?)` (cut never inside a character, the mark included),
  `report(report, bounds?)` (failing cases kept first past the case bound, `truncated` counts the
  cut), `summary(report, reportRef)` → `TestRunSummary` (counts over every case, the failing ones
  bounded, `failedTotal` over all). The full report stays a file behind `reportRef`.
- A case id is `<file> > <suite…> > <name>` (`#<n>` for a repeat) — stable across runs of the same
  tree. `TEST_FAILING_STATUSES` (`failed`, `error`, `timed-out`) fail a run.

## Criteria tags

A test proves a criterion by carrying `[AC:<card>/<criterion>]` in its name or an enclosing suite's
(`CRITERIA_TAG_*`, `CRITERIA_REF_SEPARATOR`); `TestCaseResult.criteria` lists the refs read from both.
`criteriaTagHelper`: `tag` / `ref` throw a `TypeError` for a card code or criterion id a tag cannot
carry; **`tagOf` / `refOf` answer `null` instead** — the form for a reader that skips what it cannot
tag (a ledger, a prompt) rather than failing; `parseRef`, `refsOf(text)` (in order, each once),
`namePattern(refs)` (an escaped `-t` source; throws for an empty list).

## Test identities and the artifacts sidecar

- **`TestIdentity`** `{ persona, label?, issuer?, loginHint?, cookie?: TestIdentityCookie, app? }` —
  one entry of the `VIABLE_TEST_IDENTITIES` file (a JSON list, or `{ identities }`): how a persona
  signs in through the test IAM (in a browser or over HTTP), written by the executors, read by the
  target's test kit; `issuer` is the only origin the kit's HTTP sign-in follows.
- **`TestArtifactsSidecar`** `{ version: TEST_ARTIFACTS_SIDECAR_VERSION, artifacts: [{ name, file?,
  kind, path }] }` — `TEST_ARTIFACTS_SIDECAR` (`artifacts.json`) inside `VIABLE_TEST_ARTIFACTS`,
  written by the kit; `testReportHelper.attachArtifacts` joins an entry to its case by id, or by name
  and file, and reports the path project-relative. Kinds (`TEST_ARTIFACT_KINDS`): `screenshot`, `trace`,
  `console`, `network`, `log`, `aria` (the page's accessibility tree at the failure, YAML); an entry of
  another kind is dropped.

## The port plan (`./slot`)

`targetPortsHelper.plan(offset = 0)` → `TargetPortPlan` — every port one target run binds, shifted by
one offset. **Offset 0 is exactly the serving constants** (`TARGET_API_PORT`, `TARGET_WEB_PORT`,
`TARGET_WORKER_PORT`, the boot check, the production web and the app map's per-app series) plus the
test stack: api `TARGET_TEST_API_PORT` 3200 (+ the app map's api step per app), worker 3203, web 5473
(+1 per app), the fake model 3300, the IAM mock 3400. `blockOffset(k)` = `k × TARGET_PORT_BLOCK`
(1000): blocks never share a port the run binds. `appPorts(plan, { index })`; `portsOf(plan,
maxIndex?)` — every bound port, production excluded, sorted and unique (what a lock file claims).
A bad offset or a port past `TARGET_PORT_MAX` throws a `RangeError`. A run keeps its block across
resumes: the IAM issuer and the redirect URIs are composed from these ports. The plan is plain data.

## The target's test tree (`./integrity`)

- `TARGET_TEST_DIR` (`tests`, at the root) holds `TargetTestKind` folders `kit`, `unit`,
  `integration`, `e2e`, `fixtures`; a level holds one folder per app beside a one-app project's flat
  files. It is never a workspace entry (the `Workspaces` rule) and never in a build graph.
  `TARGET_TEST_TSCONFIG` is its own compiler configuration; `TARGET_VERIFY_DIR` (`.viable`,
  git-ignored) holds reports and diagnostics.
- `TARGET_TEST_KIT_PACKAGE` (`@owlmeans/viable-test-kit`) is a ROOT dev dependency only.
  **`IntegrityRule.TestReference`**: an application file under the packages directory importing the
  test tree or the kit (any import form; comments stripped first by a scanner that reads strings,
  templates and regex literals as text, so `'./pages/*.tsx'` opens no comment), or a package manifest declaring
  the kit — the application never reaches its tests, so no bundle carries them.
- **`IntegrityRule.DiagScript`**: the root `viable:diag` script (`TARGET_DIAG_SCRIPT_NAME`), when
  declared, is exactly `TARGET_DIAG_SCRIPT` (`bun ./scripts/viable-diag.ts`) — it is spawned by name,
  like a build script. Absent passes, so a tree no migration brought current still verifies.
  **`IntegrityRule.LifecycleScript`** also refuses the hooks Bun runs around a pinned script
  (`TARGET_SCRIPT_HOOK_PREFIXES`: `pre<name>`, `post<name>`) — `previable:diag` / `postviable:diag` at the
  root (declared or not), `prebuild` / `postbuild` wherever `build` is pinned. Its file
  and parts (`TARGET_DIAG_SCRIPT_FILE`, `TARGET_DIAG_SCRIPT_PARTS`) are protected in the current
  layout and never required.
- `targetTestTreeHelper` (pure): `scopeOf(level, app?)`, `kindOf(path)` (`null` outside `tests/` and
  for a file directly in it), `siteScopeOf(structure)` (`tests/e2e/<site part>` — the site part is no
  app: browser specs only; `null` without one), `referencesOf(path, text)`,
  `verifyReferences(files)` (`null` entries skipped).

## Tests

`slot-test-commands.spec.ts` (commands, deadlines, capabilities, payload schema, environment) ·
`testing-command.spec.ts` ·
`testing-junit.spec.ts` · `testing-report.spec.ts` (the status rule, a failing exit with every case
passed reading `error`) · `testing-bound.spec.ts` · `testing-tags.spec.ts` (`tagOf` / `refOf` null
where `tag` / `ref` throw) · `target-ports.spec.ts` (offset 0 = today, blocks disjoint) ·
`integrity-test-tree.spec.ts` (vocabulary, scopes, the reference rule, identities and sidecar) ·
`integrity-tests.spec.ts` (`DiagScript`, pre/post hooks of pinned scripts, the test tree never a workspace).
