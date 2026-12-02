# Getting started — build a fullstack OwlMeans Common app

In this guide you build a minimal fullstack OwlMeans Common app with three workspaces: `common`,
`api` and `web`. It uses in-memory and static resources, so there is no database, external service
or authentication to set up. You get:

- a **shared contract** (`common`): routes/entrypoints, schemas and types used by both sides;
- a **backend** (`api`) built on `@owlmeans/server-app` that keeps session data in an in-memory
  static resource (`@owlmeans/static-resource`);
- a **web UI** (`web`) built on `@owlmeans/web-panel` with shadcn UI, a two-layer navigation shell
  declared as data, and a few screens.

The result is a working app whose **Session** screen creates, lists and removes items stored per
browser session in process memory on the API.

There are two ways to get there:

- **[Option A — Scaffold it](#option-a--scaffold-it-recommended)** with `@owlmeans/create-app` (one command).
- **[Option B — Do it manually](#option-b--do-it-manually)** to understand every moving part.

Both produce the same application; Option A also adds the agent files (`AGENTS.md`, skills,
memory). If you only want to run something, use Option A. If you want to learn the framework, read
Option B.

> This mirrors how real OwlMeans apps are structured, stripped down to the essentials. When you
> later need a database, auth, OIDC, websockets, etc., swap the in-memory resource for
> `@owlmeans/mongo-resource` / `@owlmeans/redis-resource` and add the relevant server/client
> packages; the shape stays the same.

---

## Prerequisites

- [Bun](https://bun.sh). The generated root `package.json` pins `bun@1.4.2` in `packageManager`
  and its scripts run through `bun run`, so you need Bun even when npm or yarn installs the
  dependencies (`--pm npm`, `--pm yarn`).
- Node.js, for `npx`.

---

## Option A — Scaffold it (recommended)

```sh
npx @owlmeans/create-app@^0.2.6-alpha.0 my-app
# or
npm create @owlmeans/app@^0.2.6-alpha.0 my-app
# or
bun create @owlmeans/app@^0.2.6-alpha.0 my-app
```

With `npm create`, put `--` before the scaffolder's flags:
`npm create @owlmeans/app@^0.2.6-alpha.0 my-app -- --bare`.

This copies the three-workspace project below, runs `git init` and installs dependencies. By
default it deploys agent guidance into `.agents/skills/` by running
[`@owlmeans/agent-skills`](https://www.npmjs.com/package/@owlmeans/agent-skills) in-process. With
`--no-install`, the installer finds no packages yet and deploys only its bundled general skills;
run `npx @owlmeans/agent-skills@^0.2.6-alpha.0` after installing to add the package-specific ones.

It also writes **`AGENTS.md`**, the always-on project context that every coding agent reads. It
holds the rules a real OwlMeans monorepo uses (Git Workflow, Code structure, Reporting, Memory,
Self-Education, Reuse before you build, Logging) and a project-purpose placeholder. The first time
you open the project in an agent, the agent asks what the project is for and fills in the
placeholder. Claude Code reads `AGENTS.md` directly (there is no `CLAUDE.md`), and the committed
hook keeps the symlinks Claude Code needs in `.claude/skills/` fresh. Agent memory is a single
shared graph store at **`.agents/memory/`** (index `MEMORY.md`); the scaffold seeds the index.

The ten harness skills ship with the project itself (`agent-memory`, `getting-started`, `git`,
`logging`, `memory-promotion`, `memory-recompact`, `owlmeans-code-structure`, `reuse-code`,
`self-education`, `skill-authoring`). They are present even with `--no-install` or `--no-skills`,
and the project can grow its own guidance from day one.

Useful flags: `--name <name>`, `--slug <slug>`, `--lang <code>`, `--description <text>`, `--bare`,
`--pm <bun|npm|yarn>`, `--no-install`, `--no-skills`, `--no-git`, `--yes`. See
`npx @owlmeans/create-app@^0.2.6-alpha.0 --help`.

Then run it:

```sh
cd my-app
bun run dev          # API on :3000, web on :3001
```

Open <http://localhost:3001>, go to **Session**, and add/remove items. Refresh and they persist for
your session (a `sid` kept in `localStorage`); restart the API and they are gone (in-memory).

Jump to [How it works](#how-it-works) for an explanation of the generated code.

---

## Option B — Do it manually

### 1. Create the workspace

```sh
mkdir my-app && cd my-app
git init
```

`package.json` (bun workspaces):

```json
{
  "name": "my-app",
  "private": true,
  "type": "module",
  "packageManager": "bun@1.4.2",
  "workspaces": ["sources/*"],
  "scripts": {
    "dev": "bun run --filter './sources/common' build && bun run --filter './sources/*' --parallel dev",
    "build": "bun run --filter './sources/*' build",
    "typecheck": "bun run --filter './sources/*' typecheck"
  }
}
```

`bunfig.toml` pins the hoisted linker, so React and the `@owlmeans/*` singletons resolve to one
copy across the workspaces:

```toml
[install]
linker = "hoisted"
```

Add a `.gitignore` with `node_modules`, `build`, `dist`, `*.tsbuildinfo` and `.env`.

Each workspace under `sources/` is its own package: `my-app-common`, `my-app-api` and
`my-app-web`. All three have `dev`, `build` and `typecheck` scripts: `tsc -b -w` / `tsc -b` for
common (built to `build/`, which its `exports` point at), `bun --watch src/index.ts` / `tsc` /
`tsc --noEmit` for the api, and `vite` / `vite build` / `tsc --noEmit` for the web. The api and the
web check in full against common's fresh `build/` on every run, so a changed contract shows up in
both; an incremental `tsc -b` would skip them because their own sources did not change. The api
and the web depend on `my-app-common` as `workspace:^`; the
[template's manifests](https://github.com/owlmeans/common/tree/main/packages/create-app/template/sources)
list the exact dependencies.

Every package extends the shared TypeScript configs from `@owlmeans/dep-config`, a published
package. Add it as a dev dependency in each workspace and `extends` its `tsconfig.base.json`
(plus `tsconfig.react.json` for web, `tsconfig.node.json` for the api).

### 2. `sources/common` — the shared contract

Declare the API as OwlMeans **protocols**: a `route()` (alias, path segment and options) wrapped
by `protocol()` (or `openProtocol()` when a route intentionally has no payload contract). Put AJV
validation and TypeScript types in `contract.request(...)`, and access rules in protocol options.
Use a session id as a route param so the demo needs no auth.

`sources/common/src/consts.ts`:

```ts
export const APP = 'my-app'
export const APP_WEB = 'my-app-web'
export const APP_API = 'my-app-api'
export const WEB_PORT = 3001
export const API_PORT = 3000
```

`sources/common/src/entrypoints.ts` keeps the alias strings private and exports protocol objects:

```ts
import { contract, openProtocol, protocol, typed } from '@owlmeans/entrypoint'
import { frontend, route, RouteMethod } from '@owlmeans/route'
import { AddItemSchema, ItemParamsSchema, SessionParamsSchema } from './schemas.js'
import type { SessionItem } from './types.js'

const aliases = {
  session: {
    base: 'my-app:api:session',
    list: 'my-app:api:session:list',
    add: 'my-app:api:session:add',
    remove: 'my-app:api:session:remove',
  },
  web: {
    base: 'my-app:web:base',
    home: 'my-app:web:home',
    session: 'my-app:web:session',
    about: 'my-app:web:about',
  },
}

const sessionBase = protocol(route(aliases.session.base, '/session'), contract())
const webBase = openProtocol(route(aliases.web.base, '/', frontend()))

export const session = {
  base: sessionBase,
  list: protocol(
    route(aliases.session.list, '/:sid/items', { parent: sessionBase, method: RouteMethod.GET }),
    contract.request({ params: SessionParamsSchema }, typed<SessionItem[]>()),
  ),
  add: protocol(
    route(aliases.session.add, '/:sid/items', { parent: sessionBase, method: RouteMethod.POST }),
    contract.request({ params: SessionParamsSchema, body: AddItemSchema }, typed<SessionItem>()),
  ),
  remove: protocol(
    route(aliases.session.remove, '/:sid/items/:id', { parent: sessionBase, method: RouteMethod.DELETE }),
    contract.request({ params: ItemParamsSchema }, typed<{ removed: boolean }>()),
  ),
}

/** Frontend routes are protocol declarations too; the web project binds their screens. */
export const web = {
  base: webBase,
  home: openProtocol(route(aliases.web.home, '/', frontend({ default: true, parent: webBase }))),
  session: openProtocol(route(aliases.web.session, '/session', frontend({ parent: webBase }))),
  about: openProtocol(route(aliases.web.about, '/about', frontend({ parent: webBase }))),
}

/** The shared immutable protocol tree. Runtime packages bind their own handlers and screens. */
export const appProtocols = Object.freeze({
  api: Object.freeze({ session }),
  web: Object.freeze(web),
})
```

A route declaration is plain, immutable data. Its `path` is the **segment** it contributes under
its `parent` (passed as the parent protocol object, not its alias), and nothing rewrites it later.
`session.list` therefore reads `/:sid/items` under `session.base`'s `/session`, under the api
service's `base: 'api'`. The address `GET /api/session/:sid/items` is computed on demand by
whoever asks for it. That is why the same declaration serves the server that mounts it and the
browser that calls it.

The shared config (`sources/common/src/config.ts`) registers both services, so the web knows where
the API lives. `base: 'api'` prefixes every API route with `/api`. `security.unsecure` is required
in local dev because the API serves plain HTTP. Without it, the web client builds `https://` URLs
and every call fails:

```ts
import { AppType, service } from '@owlmeans/config'
import { API_PORT, APP, APP_API, APP_WEB, WEB_PORT } from './consts.js'

const cfg = service({ type: AppType.Frontend, service: APP_WEB, host: 'localhost', port: WEB_PORT })
service({ type: AppType.Backend, service: APP_API, host: 'localhost', port: API_PORT, base: 'api' }, cfg)
cfg.alias = APP
// Local dev serves the API over plain HTTP. Remove this in production (use TLS).
cfg.security = { unsecure: true }
export const commonConfig = cfg
```

This file runs in Bun **and** in the browser, so it sets no log level and no `cfg.debug` flag
(`debug.all` does not control logging and must never reach production). Each runtime's own
`config.ts` sets `cfg.log` from its environment, as the api and web steps below show.

Add `types.ts` (`SessionItem`, `AddItemPayload`, `SessionParams`, `ItemParams`) and `schemas.ts`,
with one `schema<T>(...)` from `@owlmeans/entrypoint` (an AJV `JSONSchemaType<T>`) per payload.
Then re-export everything from `index.ts`.

### 3. `sources/api` — backend with an in-memory session resource

Register the static resource in the context and `bind()` each shared protocol with a handler.
`src/types.ts` widens the context with the resource getter, and `src/context.ts` registers the
resource under the `SESSION_ITEMS` alias (`'session-items'`, kept in `src/consts.ts`):

```ts
// sources/api/src/types.ts
import type { AppConfig, AppContext } from '@owlmeans/server-app'
import type { StaticResourceAppend } from '@owlmeans/static-resource'

export interface Config extends AppConfig {}

export interface Context<C extends Config = Config> extends AppContext<C>, StaticResourceAppend {}
```

```ts
// sources/api/src/context.ts
import { makeContext as makeBasicContext } from '@owlmeans/server-app'
import { appendStaticResource } from '@owlmeans/static-resource'
import { SESSION_ITEMS } from './consts.js'
import type { Config, Context } from './types.js'

export const makeContext = <C extends Config, T extends Context<C>>(cfg: C): T => {
  const context = makeBasicContext<C, T>(cfg, true)   // true: no default auth service
  appendStaticResource<C, T>(context, SESSION_ITEMS)   // in-memory; no DB
  return context
}
```

The session domain is one object built by a factory, bound to the context and to the session it
serves (`src/models/session.ts`; its `SessionModel` interface lives in `src/models/session/types.ts`):

```ts
import { randomUUID } from 'node:crypto'
import type { SessionItem } from 'my-app-common'
import { SESSION_ITEMS } from '../consts.js'
import type { Context } from '../types.js'
import type { SessionModel } from './session/types.js'

export const makeSessionModel = (context: Context, sid: string): SessionModel => {
  const resource = context.getStaticResource<SessionItem>(SESSION_ITEMS)

  const list: SessionModel['list'] = async () => {
    const { items } = await resource.list(
      { sessionId: sid },
      { sort: [{ field: 'createdAt', order: 'desc' }] }
    )
    return items
  }

  const add: SessionModel['add'] = async text => await resource.create({
    id: randomUUID(), sessionId: sid, text, createdAt: new Date().toISOString(),
  })

  const remove: SessionModel['remove'] = async id => {
    const existing = await resource.load(id)
    if (existing == null || existing.sessionId !== sid) return { removed: false }
    await resource.delete(id)
    return { removed: true }
  }

  return { list, add, remove }
}
```

`list` asks the resource the whole question rather than filtering afterwards: every resource
takes the same criteria language, and the in-memory ones are unpaged.

> `list` answers `{ items, total }`. A bare criteria value means equality and a bare array means
> "any of these"; `sort` is a field name or `{ field, order }`. That criterion on `sessionId` is the
> whole "session scoping": each browser sends its own `sid`.

Create the handlers from the shared protocols, so each callback receives the validated
body/params and the context with no local casts. The template keeps one handler per file under
`src/app/session/` and re-exports them from its `index.ts`:

```ts
import { handlers } from '@owlmeans/server-app'
import { session } from 'my-app-common'
import { makeSessionModel } from '../../models/session.js'
import type { Context } from '../../types.js'

const handle = handlers<Context>()

export const add = handle.body(session.add, async (payload, context, request) =>
  await makeSessionModel(context, request.params.sid).add(payload.text))

export const list = handle.params(session.list, async (params, context) =>
  await makeSessionModel(context, params.sid).list())

export const remove = handle.params(session.remove, async (params, context) =>
  await makeSessionModel(context, params.sid).remove(params.id))
```

`sources/api/src/entrypoints.ts` binds them and merges the framework's default `entrypoints`:

```ts
import { entrypoints } from '@owlmeans/server-app'
import { bind } from '@owlmeans/server-entrypoint'
import { appProtocols } from 'my-app-common'
import * as handlers from './app/session/index.js'

/** Local server bindings for the shared session protocol tree. */
export const appBindings = [
  ...entrypoints,
  bind(appProtocols.api.session.base),
  bind(appProtocols.api.session.list, handlers.list),
  bind(appProtocols.api.session.add, handlers.add),
  bind(appProtocols.api.session.remove, handlers.remove),
]
```

`bind` materializes the immutable protocol declaration without changing the shared tree. The
protocol carries its request/response types and access rules to every package that binds it.

`sources/api/src/index.ts` boots it:

```ts
import { logger } from '@owlmeans/log'
import { main } from '@owlmeans/server-app'
import config from './config.js'
import { makeContext } from './context.js'
import { appBindings } from './entrypoints.js'
import type { Config, Context } from './types.js'

const log = logger('api')
const context = makeContext<Config, Context>(config)

main<{}, Config, Context>(context, appBindings).catch(error => {
  log.error('Start failed', error)
  process.exit(1)
})
```

`config.ts` does `config<Config>(APP_API, commonConfig as Config)`, so the port comes from the
`APP_API` service route. It also takes the log level from the runtime environment. Add
`@owlmeans/log` to the api's dependencies; the type-only import gives the config its `log` field:

```ts
import type {} from '@owlmeans/log'

cfg.log = { level: process.env.LOG_LEVEL || 'info', debug: process.env.LOG_DEBUG ?? '' }
```

`LOG_DEBUG` lists scopes forced to debug (`*` for all); Bun reads a local `sources/api/.env` by
itself. Log through `logger('<scope>')` from `@owlmeans/log`, never `console.*`.

### 4. `sources/web` — shadcn UI navigation + layout

The web layer wraps `@owlmeans/web-panel`'s `PanelApp` (already shadcn/Tailwind v4, not MUI).
`web-panel` keeps its own shadcn primitives private (inside the package under `src/@/`, imported
relatively), so the app vendors nothing for it. The app supplies the peers web-panel declares
(React, Tailwind v4, the Radix primitives, `clsx`, `tailwind-merge`, …), its theme tokens and an
`@source` line. The screens below use a few shadcn primitives of the app's own
(`src/components/ui/*`, with `cn()` in `src/lib/utils.ts`), imported through the `@` alias.

`vite.config.ts` wires the `@` alias, Tailwind v4, React and the third-party notices:

```ts
import { createThirdPartyNoticesPlugin } from '@owlmeans/dep-config/notices'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [
    createThirdPartyNoticesPlugin({ root: import.meta.dirname, additionalPackages: ['tailwindcss'] }),
    react(),
    tailwindcss(),
  ],
  server: { port: 3001, host: '0.0.0.0', strictPort: true },
  resolve: {
    // Vite resolves the `paths` of tsconfig.json itself since 8 — no plugin needed.
    tsconfigPaths: true,
    alias: [{ find: '@', replacement: path.resolve(import.meta.dirname, 'src') }],
    dedupe: [
      'react', 'react-dom', 'react-i18next', 'i18next',
      '@owlmeans/client', '@owlmeans/client-i18n', '@owlmeans/web-client', '@owlmeans/web-panel',
    ],
  },
})
```

The notices plugin writes the `THIRD-PARTY-NOTICES.txt` that the footer links to.

`src/index.css` is `@import "tailwindcss";`, one `@source` line, and the shadcn `@theme` tokens
web-panel paints with (`--color-background`, `--color-primary`, … and a `.dark` variant; the
web-panel README lists them all):

```css
@import "tailwindcss";

@source "../../../node_modules/@owlmeans/web-panel/src";
```

Tailwind scans this app's sources plus whatever `@source` names, and `node_modules` is excluded from
that scan by default. Without the line, the classes that exist **only** inside `@owlmeans/web-panel`
components (the whole navigation shell and footer) never reach the stylesheet, and the app renders
an unstyled menu. Every consumer of `web-panel` needs the line, not just this scaffold.

`src/context.ts` builds the browser context with one factory, called once per process. It composes
the layer below plus the `append*` mixins this app needs (`src/types.ts` declares `Config` and
`Context` over web-panel's `AppConfig` and `AppContext`):

```ts
import { makeContext as makeBasicContext, useContext as useBasicContext } from '@owlmeans/web-panel'
import { appendStateResource } from '@owlmeans/state'
import { SESSION_STATE } from './consts.js'
import type { Config, Context } from './types.js'

export const useContext = (): Context => useBasicContext<Config, Context>()

export const makeContext = <C extends Config, T extends Context<C>>(cfg: C): T => {
  const context = makeBasicContext<C, T>(cfg)
  appendStateResource<C, T>(context, SESSION_STATE)   // the client store the screens read
  return context
}
```

A state resource lives **on the context**, which is what separates it from a store held beside the
app: a screen, a guard and a service all reach the same records through the same container.
`src/consts.ts` holds its alias (`SESSION_STATE = 'session-items'`), the `localStorage` key of the
session id and the footer links.

Render with `render` from `web-client`. Routing resolves itself from the active router plugin.
`makeContext` already registered `@owlmeans/web-router`, so `PanelApp` takes no router prop:

```tsx
import type { AppContext } from '@owlmeans/web-client'
import { render as basicRender } from '@owlmeans/web-client'
import { PanelApp } from '@owlmeans/web-panel'
import type { Config, Context } from './types.js'

export const render = <C extends Config, T extends Context<C>>(context: T) => {
  basicRender(<PanelApp context={context as unknown as AppContext} />)
}
```

Wire routes to components in `src/entrypoints.ts`. `web.base` renders the layout; `web.home` is
its default child; the session and about screens are further children. Bind backend protocols with
`bindAll` so the client can call them:

```ts
import { bindAll, bindScreen, entrypoints as baseEntrypoints, handler } from '@owlmeans/web-panel'
import { appProtocols } from 'my-app-common'
import { MainLayout } from './layout/main.js'
import { AboutScreen } from './screens/about.js'
import { HomeScreen } from './screens/home.js'
import { SessionScreen } from './screens/session.js'

/** Local browser bindings for shared API and screen protocols. */
export const appBindings = [
  ...baseEntrypoints,
  ...bindAll(appProtocols.api),
  bindScreen(appProtocols.web.base, handler(MainLayout)),
  bindScreen(appProtocols.web.home, handler(HomeScreen)),
  bindScreen(appProtocols.web.session, handler(SessionScreen)),
  bindScreen(appProtocols.web.about, handler(AboutScreen)),
]
```

A frontend entrypoint that **has children needs one of them declared `default: true`**; that is
why `web.base` gets `web.home`. Without a default child, a parent route renders blank at its own
path.

Calling a backend protocol from the client requires its `bind`/`bindAll` entry in the browser package,
so the browser can reach only what the app asked for. Once bound, a protocol answers three explicit
questions:

```tsx
const items = await ctx.entrypoint(session.list).call({ params: { sid } })  // the value
const { value, outcome } = await ctx.entrypoint(session.add)
  .invoke({ params: { sid }, body: { text } })                             // value + outcome
const href = await ctx.entrypoint(web.about).url()                         // the address
```

`call` resolves to what the endpoint answered and throws the reply's error, so a caller that only
needs the value never inspects an outcome. `invoke` gives `{ value, outcome }` for the cases where
the outcome decides what happens next. `url` builds the address with `:params` filled in and the
query appended. The address is absolute when the route belongs to another service, or when you ask
with `{ absolute: true }`. A **screen** entrypoint answers `url()` and refuses `call()`/`invoke()`: a
screen is navigated to, not called.

The screen keeps nothing in component state. `makeContext` registers a `@owlmeans/state` resource,
and the screen subscribes to it:

```tsx
import { useStoreList } from '@owlmeans/client'

const store = ctx.getStateResource<SessionItem>(SESSION_STATE)
const items = useStoreList<SessionItem>({ resource: SESSION_STATE })

const load = async () => {
  const data = await ctx.entrypoint(session.list).call({ params: { sid } })
  await store.replace(data)
}
```

`replace` writes every record it is given and drops every record it does not name, which is exactly
what "the server just told us what exists" means. Saving item by item would leave behind the ones
deleted elsewhere. Subsequent writes are ordinary resource calls (`store.save(item)` after an add,
`store.delete(id)` after a remove), and every subscriber re-renders on its own.

`useStoreList` hands back **models**, not bare records, so the row reads `item.record.text` and
writes with `item.update({ ... })`. `useStoreModel(id)` is the single-record form; when the store
holds nothing under that id, it returns a model whose `empty` is true instead of throwing.

Navigation is **data**, kept in `src/nav.ts`. Sections are the top menu; a section's items are the
side menu shown while that section is active:

```ts
import type { PanelNavConfig } from '@owlmeans/web-panel'
import { web } from 'my-app-common'

export const navConfig: PanelNavConfig = {
  sections: [
    { name: 'home', label: 'Home', items: [{ alias: web.home.alias, label: 'Overview' }] },
    {
      name: 'demo', label: 'Demo', items: [
        { alias: web.session.alias, label: 'Session' },
        { alias: web.about.alias, label: 'About' },
      ]
    },
  ],
}
```

The footer links live in `src/consts.ts`. The shell's footer draws the "Powered by OwlMeans" credit
itself, so it is never one of them:

```ts
import type { PanelNavLink } from '@owlmeans/web-panel'
import { web } from 'my-app-common'

export const footerLinks: PanelNavLink[] = [
  { href: '/THIRD-PARTY-NOTICES.txt', label: 'Third-party notices' },
  { alias: web.home.alias, label: 'My App' },
]
```

An item addresses a screen by **entrypoint alias** (the protocol's `alias`), never by URL. The
router resolves the path, so the item stays correct when a route changes shape. Note the two
shapes above: **Demo** holds two screens, so its side menu renders; **Home** holds one, and a
section with a single screen renders **no side menu at all**.

`src/layout/main.tsx` is then just the shell. `NavLayout` draws the header, the section menu, the
active section's screen menu, the content and the footer, and the matched child screen arrives as
`children`:

```tsx
import type { FC, PropsWithChildren } from 'react'
import { NavLayout } from '@owlmeans/web-panel'
import { navConfig } from '@/nav'
import { footerLinks } from '@/consts'

export const MainLayout: FC<PropsWithChildren> = ({ children }) => (
  <NavLayout nav={navConfig} title="My App" footer={footerLinks} containerClassName="max-w-4xl">
    {children}
  </NavLayout>
)
```

`containerClassName` sets the page width of the header, the content and the footer at once. It is
merged over the shell's default classes, so a width-only value keeps the default padding and
centring; leave it out for the default width.

The labels above are literal. Drop them and they resolve through the panel i18n keys instead
(`nav.<section>` for sections, `modules.<alias>` for items and footer links), falling back to a
humanized alias. `NavLayout` takes a `translate` prop for that and never reads an i18n context on
its own, so this app, which mounts no i18n provider, still renders.

`src/config.ts` sets the browser's log level at build time. The logger is configured before the
first render, so it cannot wait for the API's config:

```ts
const env = import.meta.env
cfg.log = { level: env.VITE_LOG_LEVEL || (env.PROD ? 'info' : 'debug'), debug: env.VITE_LOG_DEBUG ?? '' }
```

Declare `VITE_LOG_LEVEL` / `VITE_LOG_DEBUG` on `ImportMetaEnv` in `src/vite-env.d.ts`; local values
go in `sources/web/.env`.

Finally, `src/index.tsx` registers entrypoints and service routes, then renders:

```tsx
import './index.css'
import { APP_API, APP_WEB } from 'my-app-common'
// ...
const context = makeContext<Config, Context>(config)
context.registerEntrypoints(appBindings)
context.serviceRoute(APP_WEB, true)
context.serviceRoute(APP_API, true)
render<Config, Context>(context)
```

### 5. Run it

```sh
bun install
bun run dev      # API :3000, web :3001
```

### 6. Add agent guidance

Install the OwlMeans agent skills into the project:

```sh
npx @owlmeans/agent-skills@^0.2.6-alpha.0
```

This walks the whole project tree for `node_modules/@owlmeans/*/agent-meta/`, at the root **and**
under `sources/*` (bun often keeps workspace-only deps there). It copies the skills it finds, plus
the general skills bundled with the installer, into `.agents/skills/`. Re-run after upgrading
`@owlmeans/*` packages.

---

## How it works

| Concern | Package | What you wrote |
|---------|---------|----------------|
| Shared routes + validation + types | `@owlmeans/entrypoint`, `@owlmeans/route`, `@owlmeans/config` | `sources/common` |
| Backend server + handlers | `@owlmeans/server-app` | `makeContext`, `handlers`, `bind`, `main` |
| In-memory session store | `@owlmeans/static-resource` | `appendStaticResource` + `getStaticResource` |
| Web shell, routing, i18n | `@owlmeans/web-panel`, `@owlmeans/web-client` | `PanelApp`, `bindScreen(handler(...))` |
| Client store the screens read | `@owlmeans/state` (hooks: `@owlmeans/client`) | `appendStateResource`, `store.replace`, `useStoreList` |
| Two-layer navigation + footer | `@owlmeans/web-panel` (model: `@owlmeans/client-panel`) | `src/nav.ts`, `NavLayout` in `src/layout/main.tsx` |
| Logging, level per environment | `@owlmeans/log` | `cfg.log` in the api's and web's `config.ts` (`LOG_*`, `VITE_LOG_*`) |
| Styling | Tailwind v4 (web-panel's primitives stay inside the package) | the `@theme` tokens and the `@source` line in `src/index.css`; the screens' own `src/components/ui/*` |

**The single source of truth is `sources/common`.** The api materializes its entrypoints with handlers;
the web materializes the same entrypoints with screen components and calls them. Change a route or
schema once and both sides stay in sync.

## Where to go next

- Swap in a real database: `@owlmeans/mongo` + `@owlmeans/mongo-resource` (or
  `@owlmeans/redis` + `@owlmeans/redis-resource`) instead of `@owlmeans/static-resource`.
- Add authentication: `@owlmeans/server-auth` + `@owlmeans/client-auth`, then set
  `{ guards: DEFAULT_GUARD }` on the relevant protocol declarations.
- Per-package guidance lives in each package's skill (`.agents/skills/<name>/SKILL.md`), which
  `@owlmeans/agent-skills` installs into your project.
