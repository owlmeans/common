# @owlmeans/server-config

Server-specific configuration utilities: `sservice()` helper and config-file reader.

## Overview

- `sservice()` adds a named service route to a server config (analogous to `service()` from `@owlmeans/config`, but for `BasicServerConfig`)
- `readConfigValue()` turns a value that is an absolute file path into that file's trimmed contents
- Re-exported via `@owlmeans/server-app` as `sservice`

## Installation

```bash
bun add @owlmeans/server-config@^0.2.6-alpha.0
```

## Usage

Add a service endpoint to a backend config (via `@owlmeans/server-app`):

```typescript
import { config, sservice } from '@owlmeans/server-app'

const appConfig = config('my-api')
sservice({ service: 'my-api', internalHost: 'localhost', internalPort: 3000 }, appConfig)
sservice({ service: 'auth', host: 'auth-service', port: 3001 }, appConfig)
```

Read a secret from a mounted file, with a fallback when the value is absent:

```typescript
import { readConfigValue } from '@owlmeans/server-config'

const dbPassword = readConfigValue(process.env.DB_PASSWORD, 'dev-password')
// '/run/secrets/db_password' → the file's trimmed contents; any other string is returned as is
```

## API

### `sservice<C>(route, cfg?): C`

Adds a service route (a `ServiceRoute` without `type`) to `cfg.services` and returns the config. The
`service` field of `route` becomes the service alias, `type` defaults to `AppType.Backend`, and
`host` / `port` default to `internalHost` / `internalPort`.

### `readConfigValue(value, def?): string | null`

Synchronous. `undefined` returns `def` (default `null`); a string starting with `/` or `file://` is
read with `readFileSync` and returned trimmed (useful for mounted secrets — use the absolute `/`
form, since a `file://` string is not resolved as a URL); any other string is returned as is.

### `BasicServerConfig`

Extends `CommonConfig` with:
- `secrets: Record<string, string>`

## Related Packages

- [`@owlmeans/config`](../config) — `service()` for client-accessible services; `makeConfig` base factory
- [`@owlmeans/server-app`](../server-app) — re-exports `sservice`

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.6-alpha.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
