# @owlmeans/web-wl

Web whitelabel — service factory, local protocol bindings, and React components for managing whitelabel content in browser apps.

## Overview

- `makeWlService(alias?)` — web-side whitelabel service factory
- `entrypoints` — web-side bindings for the shared whitelabel protocol
- Components for displaying whitelabel content (`WlLogo`)
- `DEFAULT_ALIAS` — `'wl-web-serivce'`

## Installation

```bash
bun add @owlmeans/web-wl@^0.2.6-alpha.0
```

## Usage

Register the service and local bindings:

```typescript
import { makeWlService, entrypoints as wlEntrypoints } from '@owlmeans/web-wl'

context.registerService(makeWlService())
const clientBindings = [...baseEntrypoints, ...wlEntrypoints, ...appBindings]
```

The OwlMeans Platform builds its whitelabel manager-store helpers on top of this in `@owlmeans/web-wl-manager`, a private package that is not published to npm.

## API

### `makeWlService(alias?)`

Creates the web whitelabel service. `alias` defaults to `DEFAULT_ALIAS` (`'wl-web-serivce'`).

### `entrypoints`

Local browser bindings for `wledEntrypoints.provide`; they do not redeclare the shared protocol.

### Components

React components for rendering whitelabel content, exported from the root entry: `WlLogo`
(`entityId?`, `defImg?`) renders the entity's wide logo from the `wl-logo` section, falling back to
`defImg`.

### Constants

- `DEFAULT_ALIAS` — `'wl-web-serivce'`

## Related Packages

- [`@owlmeans/wled`](../wled) — shared whitelabel types and constants
- [`@owlmeans/client-wl`](../client-wl) — client-side whitelabel placeholder
- [`@owlmeans/web-client`](../web-client) — base web context this service runs in
- [`@owlmeans/web-panel`](../web-panel) — typical app-side `makeContext` foundation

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
