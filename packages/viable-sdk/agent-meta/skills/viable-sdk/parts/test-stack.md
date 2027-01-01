---
name: test-stack
description: The hermetic test stack a target's integration and browser tests run against, on a developer's machine or another host's ports — TestStackUp/Status/Down, the stack's level, apps and lead app, its database, Valkey prefix, IAM mock and model, its life, what its servers reported going wrong (trouble) with no secret in it, and what the hosting process hands over (LocalTestOptions).
metadata:
  purposes: test, ops
  mentions: makeTestStackHelper, makeTestStackSupervisor, TestStackError, TEST_STACK_MARKER, LocalTestOptions, LocalTestStackUpArgs, TestStackUp, TestStackStatus, TestStackDown, TestStackTrouble, secretNames
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-sdk — The test stack

The test stack's core is the one `./test-host` exports (part [test-commands](test-commands.md) — one core,
two hosts; the port blocks; the check jobs that run against it).

## The test stack: `TestStackUp`, `TestStackStatus`, `TestStackDown`

`LocalTestStackUpArgs` is the wire body plus an optional `level`: scripted stacks default to `integration`, proxied ones to `e2e`; a unit level
is refused and a proxied stack serves e2e only. `apps` defaults to every app of the tree. `app` names the
app a run is about: it comes up with the others (added to `apps` when they leave it out) and is listed
FIRST in the stack's apps — the app a test that names none reaches (the kit's `env.app()`); an unknown
`app` is `test-stack:invalid`. Every app keeps its own test port and mount whatever the order.

The apis of their own a tree serves beside its apps (`TestStackPorts.apis`, a slot's api parts: what other programs call) run in
EVERY stack, whichever apps it was asked for: built and started like an app's api, answered at `/<mount>/api` on the stack's web
port as on the public host — a program's call there is never given the website's page under 200 —, and listed after the apps with
the stack's own root as `webUrl`. They have no bundle, and the IAM mock is not told of them: nobody signs in there. A developer's
machine serves apps only.

- **Up validates, answers at once** (`{ started: true, ready: false }`) and brings the stack up in the
  background, reusing what the preview already trusts:
  1. the host's server build (locally the regular Build; in a slot the libraries, apis and worker under
     the heavy lock);
  2. each chosen app's browser bundle rebuilt for the stack's web port (`buildWeb` — the bundle bakes its
     backend port at build time) into `.viable/stacks/<stackId>/web/<app>/`, the preview's own kept
     (locally its `dist` is parked and put back untouched). **`web: false` skips this step** — the caller's
     word that no browser opens the stack (the engine's server-side test call: a stack comes up for each
     one, and two web builds were 17 of its 33 seconds). Its web port still answers each api by its mount;
     a page there is the "not built" placeholder. The flag is the contract's (`TestStackUpArgs.web`) and
     never inferred from the level: a slot is not sent the level, so its browser run on the scripted model
     is an `integration` stack that a browser does open. Absent, the bundles are built;
  3. a probe ticket (`{ secret, expiresAt }`, mode 0600) in the stack's own `TMPDIR`, admitting nothing
     past the stack's maximum age;
  4. the host's sign-in when it has one (`iam`: the publisher's IAM mock, its probe identities
     `SLOT_STACK_PROBE_IDENTITIES_FILE` written beside the ticket, mode 0600);
  5. every chosen app's api on its test api port and the worker on the test worker port, each
     `bun dist/index.js --viable-test=<stackId>:<part>` with the allow-list, the host's `apiEnv(app)` /
     `workerEnv()`, `DATABASE_SCHEMA=test_<level>`, the queue store of `valkeyEnv` (locally the tree's own
     store with `VALKEY_PREFIX=<runId or stackId>:<level>:`; in a slot a database 1–15 of its own, the
     slot's prefix kept), `HTTP_ERROR_EXPOSURE=development` (the probe identity), `TMPDIR`, the ports,
     the sign-in's variables, the model variables and the stack marker `VIABLE_TEST_STACK=1` — what an
     application reads to stay inside the stack (a bot connection on the mock transport);
  6. one web server (`server()`, `createLocalServer`) on the test web port, routing by mount — requests
     and connection upgrades alike (§ Running the generated app locally: a socket under an api's path is
     tunnelled to that api).
  **The integrity gate is asked again immediately before each server spawn** — the builds ran long since
  `up` was admitted — and a refusal fails the stack `test-stack:refused: Refused to start the test stack: …`
  with nothing of the tree started.
  It is `ready` when every process's health answers ready for its boot id within `readyWindowMs`
  (default `TEST_STACK_READY_WINDOW`, 120 s).
- **Data an earlier stack left never keeps the application from starting.** A start that fails in the database's own words
  (`slotDatabaseHelper.refusedBy`: `resource:postgres:sync:…`, `resource:postgres:constraint…`, a failed or conflicting
  migration) stops the servers, has the host empty the level's schema (`TestStackPorts.resetData(stack, schema)`) and starts
  them once more, with the whole ready window again. Once per `up`: refused again, the fault is in the source and the
  stack fails with those words. A database nobody reached is no such refusal. A host without the port, or one that could
  not empty it, leaves the failure as it is. Locally the schema is dropped by a script on the tree's own `pg`; a slot's
  publisher empties the stack's queue database too.
- **A port must be free or reclaimed** from a process carrying `dist/index.js` and `--viable-test=` that
  holds its listening socket; a port any other process holds fails the stack.
- **One stack per directory** — `building`, `starting`, `ready`, or still winding down is
  `test-stack:busy`. The stack claims the directory BEFORE its integrity check, so two `up`s at once
  never both start (a refused one gives the directory back). While a stack is `building`, the regular
  `Build` command is refused (`Build refused: test stack <id> is building this tree …`) — two builds
  never write one `dist`.
- **Fail tears down first, then reports** `test-stack:failed: <reason>` — a build, a missing build
  output, a process that exited (with its log's tail), a terminal health answer, the ready window — so a
  caller reading the error finds every process gone and the directory free.
- **A stack lives `maxAgeMs` past its last use** (default `TEST_STACK_MAX_AGE`, 4 h): a status read of a ready stack or
  a job on it gives it its whole age again, and rewrites its probe ticket under the same secret (renamed into place), so
  a run of any length keeps the stack it tests on. One nobody uses or takes down is failed with `it outlived its
  maximum age …`.
- **`trouble` is what the servers reported going wrong**, read from their logs: each ERROR record with its cause and
  first calls, each failed background job (`event=job.fail`), each uncaught error, each model call that was refused or
  reached nobody (part `model`). `status` answers it for a ready or failed stack only — a stack coming up is polled every
  few seconds, its logs are left alone — and `down` once more, for the logs go with the folder. Everything since the
  stack came up, newest last; parts `<app>:api`, `worker`, `model`; the same line once, at its last time with
  `(N times)`; at most 20 entries of 400 characters from the last 64 KB of each log; absent when there is none. It is
  read BEFORE the servers are stopped (what they say of being stopped is no trouble) and kept in `stack.json` of a
  failed stack. Reading never throws.
- **No secret leaves a stack**: from `trouble` and from an exited server's log tail (`stack/secrets.ts`) goes every value
  of the servers' environments whose variable's name or own look says secret, and every variable the host names in
  `TestStackPorts.secretNames` whatever it looks like (the publisher names all of the owner's; the local executor
  cannot tell the owner's lines of a `.env` and names none). A new text that quotes a server's log goes through
  `scrubOf` before it is cut. Records are read first and cleaned after: an owner's value may be a word of the log's
  format. The log FILES keep what was printed — who reads one through the file commands cleans it itself.
- **Status** fails a ready stack whose process exited; a live phase a gone process recorded is
  `test-stack:unknown`. **Down** is idempotent: it cancels a bring-up, kills every process, closes the
  server and the sign-in, removes the ticket, sweeps the marker and **removes the stack's folder**; `up`
  stays refused until the bring-up winds down. A stack's process is given `TEST_STACK_TERM_MS` (0.5 s)
  to end after SIGTERM before it is killed (`records.killGroup(pid, { term })`): its schema, queue
  store and files are the stack's own and go with it, and a run waits for every `down` — the serving
  processes' 5 s is never spent on it. A new `up` prunes earlier stack folders to the newest
  `keep`, never the live one. A
  bring-up checks the cancel after every await (the relay, the build, the ticket) and tears down what it
  started before it records `down` — a cancelled stack never goes on to `starting`.
- **What a job against a READY stack receives** (`envOf`): the model URL and key, `VIABLE_TEST_APPS`
  (each app's `{ name, webUrl, apiUrl }` as JSON, the lead `app` first), the probe ticket's path, the
  scratch schema, the stack marker, the sign-in's identities file and its `jobEnv` in `env`; the first
  app's queue store in `backend`. `personaCookies(stackId, persona)` are the sign-in's.
- **Proxied:** the model comes from the relay port (`tests.relay(stackId)` locally, the agent's relay in
  the command's arguments in a slot; none offered → `test-stack:unavailable`) and a token the host can
  release dies with the stack — `release(stackId)` once, at down or at failure. The provider keys
  (`TEST_STACK_PROVIDER_KEYS`: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) are blank in a proxied stack's servers, so
  only the relay can spend.

## `LocalTestOptions` — what the hosting process hands over

| Member | Meaning |
|---|---|
| `preload(level)` | the module a level's `bun test` preloads (default the test kit's) |
| `relay(scope)` | the per-run model relay a proxied stack or job reaches; scope = the stack or job id |
| `release(scope)` | gives back the relay token of `scope` — at a proxied job's end, a proxied stack's down or failure |
| `identities` | the file of the personas' sign-in identities (the IAM mock's), handed to integration and e2e runs |
| `chromiumArgs` | the Chromium flags of e2e runs (default `TEST_CHROMIUM_ARGS`) |
| `runId` | the run a stack's key prefix names (default the stack id) |
| `readyWindowMs` | how long a stack may take to answer ready (default 120 s) |

Without them a scripted run works and a proxied one is unavailable.

Specs: `executor-check-jobs`, `executor-test-stack`, `executor-stack-trouble`, `executor-test-host` (the core on fake ports),
`check-report`, `executor-ports`, `executor-child-env` (`tests/*.spec.ts`).
