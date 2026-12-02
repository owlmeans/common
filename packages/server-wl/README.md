# @owlmeans/server-wl

Server-side whitelabeling — provides entity-specific branding and configuration via a bound backend protocol.

## Overview

- Exports `entrypoints`: local server bindings that serve the shared WL protocol to clients
- The bound `provide` handler calls every `WlProvider` service named in `cfg.wlProviders` and returns their answers keyed by service alias
- Integrates with `@owlmeans/wled` for whitelabel data definitions
- An optional `WlEntityIdentifier` service (`cfg.wlIdentifierService`) resolves a public identifier, such as a custom domain, to an entity id. The OwlMeans Platform's own DNS resolver, `@owlmeans/server-wl-dns`, is a private package and is not published to npm

## Installation

```bash
bun add @owlmeans/server-wl@^0.2.6-alpha.0
```

## Usage

Register WL entrypoints in a backend service:

```typescript
import { entrypoints as wlEntrypoints } from '@owlmeans/server-wl'
import { main, entrypoints } from '@owlmeans/server-app'

await main(context, [...entrypoints, ...wlEntrypoints, ...serverBindings])
```

Name the provider services, and optionally an entity identifier service, in the config:

```typescript
// aliases of services registered on this context that implement WlProvider
cfg.wlProviders = ['wl-info', 'wl-styles', 'wl-logo']
// optional: a WlEntityIdentifier that maps a public identifier (e.g. a domain) to an entity id
cfg.wlIdentifierService = 'wl-dns'
```

## API

### `entrypoints`

Local bound server entrypoints providing the WL configuration API endpoint. The shared immutable
declaration is `wledEntrypoints.provide` from `@owlmeans/wled`; this package supplies its handler.

### Types

- `WlProvider` — service seam a whitelabel section implements: `provide(entityId) => Promise<ProvidedWL>`
- `WlEntityIdentifier` — optional seam: `identifyEntity(identifier) => Promise<string | null>`; a `null` answer keeps the identifier as the entity id
- `WlProviderAppend` — the config this package reads: `{ wlProviders: string[], wlIdentifierService?: string }`
- `Config` / `Context` — `ServerConfig` / `ServerContext` carrying `WlProviderAppend`

## Related Packages

- [`@owlmeans/client-wl`](../client-wl) — client-side WL service that fetches from this server
- [`@owlmeans/server-app`](../server-app) — server bootstrap that includes these entrypoints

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
