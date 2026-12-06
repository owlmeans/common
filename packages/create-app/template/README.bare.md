# __APP_NAME__

__APP_DESCRIPTION__

A fullstack [OwlMeans Common](https://github.com/owlmeans/common) app, scaffolded with
[`@owlmeans/create-app`](https://www.npmjs.com/package/@owlmeans/create-app) as a bare shell —
the wiring is complete and there is no example code to delete.

## Workspaces

```
sources/
├── common/   # shared entrypoints (routes) and config — used by api AND web
├── api/      # @owlmeans/server-app backend
└── web/      # @owlmeans/web-panel + shadcn UI: navigation, layout and screens
```

## Develop

```sh
bun install
bun run dev
```

- API: http://localhost:3000
- Web: http://localhost:3001

> **Note:** The API runs over plain HTTP in dev (`cfg.security = { unsecure: true }` in
> `sources/common/src/config.ts`). `bun run dev` builds `sources/common` once, then runs every
> workspace's `dev` script in parallel (`tsc -b -w` for common, `bun --watch` for the api, `vite`
> for the web), so edits to `sources/common` are rebuilt while it runs.

## Logging

Log through `@owlmeans/log` (`const log = logger('<scope>')`), never `console.*`. The level is set
per environment, not in code:

| Runtime | Variables | Default |
|---|---|---|
| api (`sources/api/src/config.ts`) | `LOG_LEVEL`, `LOG_DEBUG` | `info` |
| web (`sources/web/src/config.ts`, build time) | `VITE_LOG_LEVEL`, `VITE_LOG_DEBUG` | `debug` under `vite`, `info` in a build |

`*_DEBUG` lists scopes forced to debug (`*` for all). Local values go in `sources/api/.env` /
`sources/web/.env` (git-ignored).

## Adding your first feature

1. **`sources/common/src/entrypoints.ts`** — declare the route as an OwlMeans *protocol* under
   `appProtocols.api`, with its AJV schemas in `contract.request(...)`. Both sides import this one
   declaration; neither re-declares the route.
2. **`sources/api`** — register a resource in `src/context.ts` (widening `Context` in
   `src/types.ts`), then `bind()` the protocol with a handler in `appBindings`
   (`src/entrypoints.ts`).
3. **`sources/web`** — add a screen under `src/screens`, declare its frontend route under
   `appProtocols.web`, bind the screen with `bindScreen` in `src/entrypoints.ts` (the API branch is
   already bound there through `bindAll(appProtocols.api)`), list it in `src/nav.ts`, and call the
   backend with `context.entrypoint(protocol).call({ params, body })`.

See the [OwlMeans getting-started guide](https://github.com/owlmeans/common/blob/main/docs/getting-started.md)
for a worked example of all three steps.

## Agent guidance

This project ships agent context in `AGENTS.md`, with skills in
`.agents/skills/` and a shared memory store at `.agents/memory/`.

Files carrying an `AUTO-GENERATED` banner are managed by
[`@owlmeans/agent-skills`](https://www.npmjs.com/package/@owlmeans/agent-skills) — don't hand-edit
them; write your own guidance as separate, un-bannered files. Refresh after adding or upgrading
`@owlmeans/*` packages:

```sh
npx @owlmeans/agent-skills@^0.2.7-alpha.0
```
