---
name: viable-test-kit
description: How to use @owlmeans/viable-test-kit — the test kit a generated application on the OwlMeans Viable rails stands on in its tests/<level> folders. testKit() and makeTestKit (the level's environment by the TEST_ENV_TABLE names), the level preloads ./preload/{unit,integration,e2e}, the scripted fake model on the generic chat-completions wire (startFakeModel, script entries chosen by specificity, scriptFixtureHelper, the ./model subpath, unscripted calls fail the test), api (calls typed by the project's protocols, as a persona through the probe header, each on the api of the app its protocol is registered for), probe (the probe organization's key), data (scratch-schema reset and seed hooks), jobs (a named job of the project's registry run on the stack's worker), personas derived from the app map, browser (persona sign-in through the test IAM, testIdentitiesHelper, the signed-out gate, the record dialog, failure artifacts in the artifacts sidecar), bot (the mock transport) and criteria-tagged test names. Use when writing, generating or running a target's tests, or a host or executor that prepares their environment.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-test-kit

**Install:** `bun add -d @owlmeans/viable-test-kit@^0.2.9-rc.0` (dev dependency only)

A generated application keeps its tests in a root `tests/` folder, one folder per level (`unit`,
`integration`, `e2e`). The executor runs each level as
`bun test --preload @owlmeans/viable-test-kit/preload/<level> ./tests/<level>` with the environment
of `TEST_ENV_TABLE` (`@owlmeans/viable-common`); this package is what those tests import. The
application's own `tests/kit/index.ts` exports `kit = testKit()` and binds the project's protocols.

```ts
// tests/kit/index.ts
import { testKit } from '@owlmeans/viable-test-kit'
import { appProtocols } from 'task-board-common' // the project's common package (its protocol declarations)

export const kit = testKit()
kit.api.use(appProtocols)

// tests/integration/tasks.test.ts
import { expect, test } from 'bun:test'
import { kit } from '../kit/index.js'
import { appProtocols } from 'task-board-common'

test(kit.criteria.name('a member lists their tasks', 'US-ABCDE', 'C1'), async () => {
  await kit.reset()
  await kit.model.script([{ when: { schema: 'TaskSummary' }, reply: { title: 'T', summary: 'S' } }])
  expect(await kit.api.as('user').call(appProtocols.task.list)).toHaveLength(0)
})
```

## The kit and its environment

`testKit()` answers the kit the level's preload seated (`testKitRegistry`); without a preload a
unit-level kit read from `process.env` is seated on first use. `makeTestKit({ level?, env?, model?,
protocols?, personas?, data? })` builds one directly. `testEnvHelper.read(level)` reads every
`TestEnv` variable the process carries; `missing` names those the table gives the level and the
process lacks, and a module that needs one refuses naming the variable (`TestKitMisconfigured`).

| Variable | Read as |
|---|---|
| `VIABLE_MODEL_URL`, `VIABLE_MODEL_KEY` | the model endpoint and its per-run token (never a provider key) |
| `VIABLE_TEST_APPS` | the test stack's apps `{ name, webUrl, apiUrl }` (a JSON list or `{ apps }`); `testEnvHelper.app(apps, name?)` picks the named one, else the stack's FIRST — the app the run is about, which the stack lists first (`main` when a run names none) |
| `VIABLE_TEST_PROBE_TICKET` | the probe ticket's path |
| `VIABLE_TEST_IDENTITIES` | the personas' sign-in identities file |
| `VIABLE_TEST_DB_SCHEMA` | the level's scratch schema (`test_<level>`) |
| `VIABLE_TEST_ARTIFACTS` | where a failing test leaves its artifacts (default `.viable/artifacts`) |
| `VIABLE_CHROMIUM_ARGS` | the staged browser's flags, split on whitespace |
| `VIABLE_TEST_STACK` | `1` on the stack's processes and on a job run against it — what the APPLICATION reads to stay inside the stack (a bot connection on the mock transport); the kit itself does not branch on it |

A job against a stack also receives the tree's `DATABASE_URL` and `VALKEY_URL` and the stack's own
`VALKEY_PREFIX` — what `data` and `jobs` connect with.

The kit: `level`, `env`, `model`, `probe`, `api`, `data`, `jobs`, `browser`, `bot`, `criteria`,
`personas()`, `usePersonas(list | source)`, `persona(key)` (throws naming the keys there are),
`reset()` (= `data.reset()`), `signIn(page, persona)`, `close()` (database, broker and browser; the
model belongs to whoever started it).

## Preloads

`./preload/unit`, `./preload/integration`, `./preload/e2e` each run `preloadHelper.install(level)`
before any test file loads:

1. Settle the model: no `VIABLE_MODEL_URL` → serve a fake on a free port and set `VIABLE_MODEL_URL` /
   `VIABLE_MODEL_KEY` for the code under test; a loopback URL → serve the fake on its port, or reach
   the one another process serves through its control API; a non-loopback URL is a relay (proxied
   mode) → a handle that refuses scripting; a port held by something that is not a fake → the same
   refusing handle, with the reason.
2. Seat the kit; for e2e, create the artifacts directory.
3. After every test: `model.assertScripted()`, then the per-test reset (`reset({ test: true })`).
4. After the run: close the kit and stop a fake this process serves.

## The fake model

`startFakeModel({ port?, host?, key? })` serves a scripted model on the generic chat-completions wire
(`/v1/chat/completions`, `/v1/models`; tools, JSON-schema output, streamed or not) with the control
API `/__viable/{script,calls,reset}`; `connectFakeModel({ url, key? })` is a handle on one another
process serves. The `./model` subpath carries the model alone, without playwright or pg — import it
from there in a process that needs only the fake (a host, an executor).

A script entry is `{ when?: { schema?, tool?, contains? }, reply, times?, check?, keep? }`:

- **Matching.** Every condition given must hold; an entry with none answers any call. Of the entries
  that hold, the MOST SPECIFIC answers — more kinds of condition, then `schema` before `tool` before
  `contains`, then more text pieces; the earlier entry among equals. `schema` names the call's
  JSON-schema response format, the tool it forces, or a declared tool when some tool is required.
- **Replies.** Text; `{ toolCalls: [{ name, args?, id? }], content? }`; or any other object — the
  structured answer, sent the way the call asked for it and checked against its schema. Tool-call
  arguments are checked against the declared parameters unless `check: false`.
- `times` — calls it answers (default 1, or `Infinity`); `keep` — survives the per-test reset.
- **Fixtures.** `model.load(path)` / `scriptFixtureHelper.read(path)` read
  `tests/fixtures/llm/<card>.<scenario>.json` (relative to the cwd): a list of entries or `{ entries }`;
  anything else throws `FakeModelScriptError`.
- **Refusals.** No matching entry → 500 `unscripted model call: <summary>`; a reply that does not fit
  the schema → 500; a wrong key → 401; a malformed request → 400; an unserved path → 404. Every call
  is recorded (`calls()`, at most 1,000; a byte-identical client retry is marked `retryOf`);
  `unscripted()` lists the unmatched ones without retries; `assertScripted()` throws naming every
  call refused as unscripted, schema-mismatched, malformed or unauthorized since the last assertion —
  so the preload fails the test after which it happened.
- A relay handle (`scripted: false`) refuses `script` / `load` with `TestKitMisconfigured`, records
  nothing and asserts nothing.

## api and probe

`kit.api.as(persona, { app?, organization?, permissions? }).call(protocol, { params, query, body })`
calls the project's own protocol declarations, typed by them, through the same client-entrypoint
composition its web uses; `kit.api.guest()` calls without authentication, and a persona that is not
signed in acts as a guest. Authentication is the probe header: `createProbeGuard` registers under
every guard alias the bound protocols name, so every guarded call carries
`Authorization: Probe <secret> <profile id> <organization> <permissions|->`. `kit.api.use(trees, app?)`
binds trees for one app or every app; a protocol the kit was not given for the app a call goes to throws
`TestKitMisconfigured` naming the alias, that app and the apps the protocol is registered for.

**Apps.** `use(trees, app)` records each declaration of the trees as that app's, by the declaration OBJECT
(two apps' trees reuse alias strings — each app's tree is stamped from main's); `use(trees)` with no app
records nothing and erases no record made before. A client's app is `{ app }` when given, else the
persona's app, else the stack's first (`main`). A client given `{ app }` sends EVERY call there. A client
given none sends a call of a declaration recorded for exactly ONE other app to that app's api — same
persona, organization and permissions; a declaration recorded for its own app, for several apps or for
none stays on the client's app. `client.app` stays the client's own app; a refused call's message
(`api:client:status:<n> (<METHOD> <url> — <alias>, as <persona> on app <app>[; registered for app <apps>])`)
names the app it went to. A project split into apps registers main's tree for every app and as `main`, and
each other app's tree with its app:

```ts
// tests/kit/index.ts of a project split into apps (the platform writes the registrations)
import { appProtocols } from 'task-board-common'
// `checkinProtocols`: the `appProtocols` the shared package's branch of the `checkin` app exports

kit.api.use(appProtocols)
kit.api.use(appProtocols, 'main')
kit.api.use(checkinProtocols, 'checkin')

// a test: no `use`, no `{ app }` — checkin's protocol reaches checkin's api as the persona
await kit.api.as('user').call(checkinProtocols.api.shift.list)
```
A client names the organization it acts in and that organization's KEY — `client.organization`,
`client.organizationKey` (null for a guest) — and `kit.api.organizationKeyOf(organization = 'probe')`
gives any probe organization's key: what the organization column of the rows its calls write holds.

`probeHelper` reads the ticket at `VIABLE_TEST_PROBE_TICKET` (`{ secret, expiresAt }`; null when
missing, malformed, too short or expired), maps a persona key to its profile `email-otp:probe-<key>`
and builds the header; `makeProbeIdentity(path)` re-reads the ticket per call. Organizations are
`probe` and `probe-other`; `probeHelper.organizationKeyOf(slug)` is the KEY the test api gives one,
exactly as the template's probe derives it — `PROBE_KEY_PREFIX` (`probekey`) and the first
`PROBE_KEY_HASH_CHARS` (16) hex digits of the slug's sha-256 (`probe` → `probekeyba9c736f19e7f60b`).
An organization's key is never read back from a row: it is known before the first call.

## data

`kit.data.reset()` empties every table of the scratch schema (identities restarted; the migrations
table `_owlmeans_migrations`, the auth tables `TEST_AUTH_TABLES` — `owl_auth_session`, `owl_auth_cache`:
the running api's sign-in state, so a signed-in page keeps its session across a reset — and `keep` left
alone) and runs the seed hooks; it refuses a schema that does not start with `test_`. The database is `DATABASE_URL` (or `opts.url`), the schema
`VIABLE_TEST_DB_SCHEMA` (or `opts.schema`). `seed(hook)` adds a hook (`tests/kit/seed.ts`), handed the
schema and a `query` inside it; `tables()`, `query(sql, params)`, `close()`.

## jobs

`kit.jobs.use(queues)` gives the project's queue registry (its backend package's `queues`; a queue
already given by name is kept; `makeTestKit({ jobs: { queues } })` too). `kit.jobs.run(job, request?,
opts?)` enqueues the job — its `job:…` alias or its protocol — with `{ body?, params?, query?,
headers? }` as the queued entrypoint's envelope, on the queue that declares it (`opts.queue` to name
one), at `VALKEY_URL` under `VALKEY_PREFIX` (the stack's: the stack's worker consumes there), and waits
until it ends (`opts.timeoutMs`, default `TEST_JOB_TIMEOUT_MS`, 30 s) →
`{ id, queue, name, state: 'completed' | 'failed', value?, outcome?, error? }`. A failed job is a
result, never a throw; no broker, no prefix or no queue declaring the job throws `TestKitMisconfigured`
(naming the declared jobs); a job that did not end in time throws `TestJobTimeout`. The kit is a
producer only — it never consumes; the broker packages load on the first `run`; `close()` releases the
connections (the kit's own `close` does).

## Personas

`personaHelper.derive(source?)` derives the project's personas from its app map (`apps`), else its
structure, else the legacy map, with `tenancy`, area `audiences` and extra `permissions`. Order: the
owner (`owner`); one per area that needs a sign-in, served by its home app (one per audience where
the area has audiences); `other-org-member` (in `probe-other`) when an area is tenanted; the guest
(`guest`, `signedIn: false`). Guest areas and the static site part get none of their own. A
`TestPersona` carries `key`, `label` (the IAM picker's button name), `app`, `area`, `kind`,
`organization` and its `organizationKey`, `tenanted`, `permissions` (the area's marker plus extras),
`signedIn` and `path`; it
is `@owlmeans/test-iam`'s persona source as it is.

## browser

`kit.browser.open({ app?, viewport?, locale?, timezoneId? })` → a session on a fresh context with
fixed pages (1280×800, `en-US`, `UTC`, reduced motion), console and network captured; `goto(path)`
resolves against the app's web.

- `signIn(page, persona, { path?, method?, timeoutMs? })` signs in through the test IAM, starting at
  `path`, else at the path `signedOutGate` last opened on that page (the gate the test just met — and
  where the person lands after), else the persona's area, else `/`: the identity's
  cookie when it has one, its `login_hint` added only to authorization requests sent to its issuer,
  else its button in the persona picker; the cookie and marketing-consent steps answered on the way;
  done when `[data-require-auth]` is gone. A guest is left signed out; a persona with no identity
  throws `TestKitMisconfigured`.
- `testIdentitiesHelper.read(path)` reads `VIABLE_TEST_IDENTITIES`: a list or `{ identities }`; `key`
  is read as `persona`, `login_hint` as `loginHint`, and an older file's `cookies` list as the cookie
  on the issuer's host. The entry shape is viable-common's `TestIdentity`.
- `signedOutGate(page, path)` → `{ loading, signIn }`: whether the gate's loading state painted, then
  the sign-in screen came. The path is remembered for the page: a following `signIn` without a `path`
  signs in from it.
- `dialogs(page)` → the one record dialog: `wait({ name? })` after its entry animation, `close()`,
  `clickOutside()`.
- `kit.browser.test(name, body, { app?, persona?, timeoutMs?, file? })` — a `bun test` case over a
  fresh page (120 s default); on failure its screenshot, console and network are saved and recorded,
  then the failure is rethrown. `capture(session, name)` records them on demand.

The artifacts sidecar is `artifacts.json` in `VIABLE_TEST_ARTIFACTS`:
`{ version: 1, artifacts: [{ name, file?, kind, path }] }` (`TestArtifactsSidecar`, kinds
`screenshot`, `trace`, `console`, `network`, `log`) — the executor joins each entry to its case by name.

## bot and criteria

`kit.bot.through(client, protocols)` drives one app's bot surface on the mock transport: `connect`,
`simulate(connection, input)`, `activity`, `waitForActivity(match, { timeoutMs?, intervalMs? })`.
`kit.bot.mock(plugins)` is `server-bot`'s mock transport for a handler driven in process.

`kit.criteria.name(title, card, criteria)` → `<title> [AC:<card>/<criterion>]…`, the one link from a
test case to the acceptance criteria it proves; `tagged(title, refs)` takes `<card>/<criterion>` refs;
`refsOf(name)` reads them back. A tag the wire cannot carry, or no criterion, throws a `TypeError`.

## Rules

- Tests import the kit from `tests/kit/index.ts`, never build a second kit per file, and never `kit.api.use`
  a tree the index already registers; `{ app }` goes only on a client meant for that one app's api.
- Script every model call a test causes; an unscripted call fails the test, never retries into a pass.
- Reset the scratch schema in the test that needs a clean slate; never point `VIABLE_TEST_DB_SCHEMA`
  at a schema outside `test_*`.
- Name every test that proves a criterion with `kit.criteria.name`; an untagged test proves nothing to
  the report.
