# @owlmeans/viable-test-kit

The test kit of an application built on the OwlMeans Viable rails.

A generated application keeps its tests in a root `tests/` folder, one folder per level (`unit`,
`integration`, `e2e`). The platform runs each level as
`bun test --preload @owlmeans/viable-test-kit/preload/<level> ./tests/<level>` with the environment
of the `TEST_ENV_TABLE` (`@owlmeans/viable-common`). This package is what those tests stand on:

- **`model`** — a scripted fake model on the generic chat-completions wire (tools, JSON-schema
  output, streamed or not) with a control API at `/__viable/{script,calls,reset}`. Script entries
  `{ when: { schema?, tool?, contains? }, reply, times? }`; an object reply is checked against the
  schema the call carries; an unscripted call answers 500 (`unscripted model call: <summary>`), is
  recorded, and fails the test after which it happened.
- **`api`** — `kit.api.as(persona).call(protocol, { params, query, body })`, typed by the project's
  own protocol declarations, through the same client-entrypoint composition its web uses; a client
  names its probe organization and that organization's key (`organizationKey`). `kit.api.use(trees, app)`
  records the trees' declarations as that app's: a client given no `{ app }` calls a protocol recorded for
  exactly one other app on that app's api.
- **`probe`** — the `Authorization: Probe …` header built from the ticket at `VIABLE_TEST_PROBE_TICKET`,
  and a probe organization's key as the test api derives it (`probeHelper.organizationKeyOf`).
- **`data`** — `kit.reset()` empties the scratch schema (`VIABLE_TEST_DB_SCHEMA`, always `test_*`;
  the migrations ledger and the auth session and cache tables stay) and runs the seed hooks.
- **`jobs`** — `kit.jobs.use(queues)` then `kit.jobs.run(job, { body })`: a named job of the project's
  registry enqueued under the stack's `VALKEY_PREFIX` and awaited until the stack's worker ends it.
- **`personas`** — derived from the app map, areas, tenancy and audiences: the owner, one per
  signed-in area (or audience), `other-org-member` when an area is tenanted, the guest.
- **`browser`** — fixed pages (viewport, locale, time zone, reduced motion), persona sign-in through
  the test IAM (cookie, `login_hint` or the persona picker; from the signed-out gate last met), the signed-in gate, the one record
  dialog, and on failure a screenshot, console and network log recorded in `artifacts.json`.
- **`bot`** — a bot surface on the mock transport, and the `server-bot` mock for unit tests.

## Installation

```bash
bun add -d @owlmeans/viable-test-kit@^0.2.9-rc.0
```

## Use

```ts
// tests/kit/index.ts
import { testKit } from '@owlmeans/viable-test-kit'
import { api } from '../../sources/common/src/entrypoints.js'

export const kit = testKit()
kit.api.use(api)

// tests/integration/tasks.test.ts
import { expect, test } from 'bun:test'
import { kit } from '../kit/index.js'

test(kit.criteria.name('a member lists their tasks', 'US-ABCDE', 'C1'), async () => {
  await kit.reset()
  await kit.model.script([{ when: { schema: 'TaskSummary' }, reply: { title: 'T', summary: 'S' } }])
  const tasks = await kit.api.as('user').call(api.task.list)
  expect(tasks).toHaveLength(0)
})
```

## Tests

`bun test ./tests` — offline; the reset spec runs only beside a local test Postgres and the jobs
round trip beside a local test broker (`tmp/e2e/host.env`), the browser spec uses the locally
installed Chromium.

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.9-rc.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
