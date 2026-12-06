# @owlmeans/web-oidc-rp

Browser-side OIDC relying party — guard, auth service, and React components for OIDC login flows.

## Overview

- `appendOidcGuard(context)` — registers the OIDC guard on a web context
- `oidcEntrypoints(extras?)` — returns local OIDC protocol bindings and the dispatcher screen
- `makeOidcAuthService(alias?)` — browser-side OIDC auth service (built on `oidc-client-ts`)
- React components for login and callback handling
- `OidcAuthPurposes` enum — `Unknown` | `Subscribe` | `Login`

## Installation

```bash
bun add @owlmeans/web-oidc-rp@^0.2.7-alpha.0
```

The package owns its private shadcn progress primitive and imports it through relative specifiers;
an application's `@` alias is not used. Supply the declared peer dependencies, then add its shipped
source to the Tailwind entry so the login progress classes are generated:

```css
@source "../../../node_modules/@owlmeans/web-oidc-rp/src";
```

## Usage

Register the guard in your web context:

```typescript
import { appendOidcGuard } from '@owlmeans/web-oidc-rp'
import { makeContext as makeBasicContext } from '@owlmeans/mui-panel'

export const makeContext = <C extends Config, T extends Context<C>>(cfg: C): T => {
  const context = makeBasicContext<C, T>(cfg) as T
  appendOidcGuard<C, T>(context)
  return context
}
```

Decorate shared declarations immutably, then bind OIDC in the web runtime:

```typescript
import { withOidcGuard } from '@owlmeans/oidc'
import { oidcEntrypoints } from '@owlmeans/web-oidc-rp'

const configuredProtocols = withOidcGuard(protocols)
const clientBindings = [
  // Bind application screens and clients against configuredProtocols here.
  ...oidcEntrypoints({ payload: { simplified: true } }),
]
```

## API

### `appendOidcGuard<C, T>(context): T`

Registers the OIDC guard service on the web context.

### `oidcEntrypoints(extras?)`

Returns browser-local bindings for the shared OIDC protocols and dispatcher screen. Decorate the
shared protocol tree with `withOidcGuard(protocols, coguards?)` from `@owlmeans/oidc`; neither
function mutates declarations or a materialized entrypoint list. `extras` overrides parametrised
dispatcher props (for example `payload.simplified`).

### `makeOidcAuthService(alias?): OidcAuthService`

Creates the browser OIDC auth service. `alias` defaults to `DEFAULT_ALIAS` (`'oidc-rp'`).

### Constants

- `DEFAULT_ALIAS` — `'oidc-rp'`
- `OidcAuthPurposes` enum: `Unknown`, `Subscribe`, `Login`

### Components

Login and callback React components exported from `./components` (re-exported at root).

## OwlMeans Platform integration notes

- Import `@owlmeans/web-oidc-rp/auth/plugins` for side effects to register `OIDC_CLIENT_AUTH` and `GOOGLE_CLIENT_AUTH` with `@owlmeans/client-auth`.
- The Google plugin uses `useValue`, persists auth control state before redirect, restores it on return, and submits URL query params as `AuthCredentials`.
- The browser starts login; the server exchanges provider code, links local identity, and returns a normal bearer token.
- Keep product authorization server-side through entrypoint gates and identity profile scopes.

## Related Packages

- [`@owlmeans/oidc`](../oidc) — shared `OIDC_GATE`, `OIDC_GUARD`, dispatcher entrypoints
- [`@owlmeans/web-client`](../web-client) — base web context this guard plugs into
- [`@owlmeans/mui-panel`](../mui-panel) — `makeContext` typically used as the base
- [`@owlmeans/client-auth`](../client-auth) — auth manager primitives the guard interacts with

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
