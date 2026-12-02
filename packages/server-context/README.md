# @owlmeans/server-context

Server-side context factory with file-based config, trusted keys, and Ed25519 guard pre-wired.

## Overview

- `makeServerContext()` creates a context with file config reader, `PLUGINS` resource, and trusted key management
- `ServerContext` extends `BasicContext` with the config-resource accessor `getConfigResource(alias?)`
- `config(service, cfg?)` builds a `ServerConfig` (app type `Backend`, `trusted` defaulted to `[]`); `@owlmeans/server-app` re-exports it
- Typically accessed through `@owlmeans/server-app`'s `makeContext`, which calls this internally

## Installation

```bash
bun add @owlmeans/server-context@^0.2.7-alpha.0
```

## Usage

Usually called indirectly through `@owlmeans/server-app`:

```typescript
import { makeContext } from '@owlmeans/server-app'
const context = makeContext(appConfig)
```

When building a custom server context:

```typescript
import { makeServerContext, config } from '@owlmeans/server-context'
import { sservice } from '@owlmeans/server-config'

const cfg = config('my-service')
sservice({ service: 'my-service', internalHost: 'localhost', internalPort: 3000 }, cfg)

const serverContext = makeServerContext(cfg)
```

## API

### `makeServerContext<C, T>(cfg): T`

Creates a server context with:
- File config reader middleware (`fileConfigReader`, also exported from `./utils`) — replaces every
  writable string config value that is a file path with that file's trimmed contents (through
  `readConfigValue` of `@owlmeans/server-config`), so a mounted secret becomes a plain config value.
  Values starting with `/` or `file://` count as paths; mount secrets at absolute `/…` paths, since a
  `file://` string is not resolved as a URL
- `PLUGINS` config resource
- Trusted key management resource
- Ed25519 guard service registration

### `config<C>(service, cfg?): C`

Creates a `ServerConfig` for `service` with app type `Backend` and `trusted` defaulted to `[]`.
Also re-exported from `@owlmeans/server-app`.

### `ServerConfig`

Extends `BasicServerConfig` (`@owlmeans/server-config`) and `BasicClientConfig`
(`@owlmeans/client-config`) with `services: Record<string, ServiceRoute>`.

### `ServerContext<C>`

Extends `BasicContext<C>` with `ConfigResourceAppend` — `getConfigResource(alias?)`.

## Related Packages

- [`@owlmeans/context`](../context) — `BasicContext` base
- [`@owlmeans/server-app`](../server-app) — higher-level `makeContext` that calls this internally
- [`@owlmeans/server-config`](../server-config) — `sservice()` used to configure services

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.7-alpha.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
