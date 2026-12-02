# @owlmeans/web-auth-token

The browser half of long-lived access tokens (API keys) — the management panel, its headless hook
and its translations. The contracts it is written against live in `@owlmeans/auth-token`.

## Overview

- `ConnectedAccessTokensPanel` — the whole feature: the panel wired to the token entrypoints
- `AccessTokensPanel` — the same panel, presentational: no I/O, renders what it is given
- `useAccessTokens(aliases?)` — the I/O half: list, create, revoke, and the issued token
- `accessTokenViewHelper` (`tokenStatus` / `formatMoment`, typed `AccessTokenViewHelper`) — the row helpers, exported for a host that builds its own view
- `cn` — the class-name merger the components are written against

## Installation

```bash
bun add @owlmeans/web-auth-token@^0.2.6-alpha.0
```

The package ships its own private shadcn primitives (`alert`, `badge`, `button`, `card`, `input`,
`label`, `select`, `table`) and imports them with relative specifiers. Its dialogs — the create /
shown-once dialog and the revoke confirmation (`ConfirmDialog`) — are the standard ones from
`@owlmeans/web-panel/dialog`, a dependency. Consumers vendor none of these files; they provide the
React, Radix (`dialog`, `alert-dialog`, `label`, `select`, `slot`) and Tailwind peer dependencies.

## The `@source` lines — required

Tailwind's scanner excludes `node_modules`, so classes that exist only inside this package — or only
inside web-panel's dialogs — never reach the application's stylesheet and the panel renders
unstyled. Add both packages' shipped `src` directories to the app's Tailwind entry:

```css
@import "tailwindcss";

@source "../../../node_modules/@owlmeans/web-panel/src";
@source "../../../node_modules/@owlmeans/web-auth-token/src";
```

The relative depth follows the app's own layout.

## Usage

Mount the routes the contracts declare, then render the panel:

```tsx
import { makeAuthTokenEntrypoints } from '@owlmeans/auth-token'
import { bindAll } from '@owlmeans/client-entrypoint'
import { ConnectedAccessTokensPanel } from '@owlmeans/web-auth-token'

context.registerEntrypoints(bindAll(makeAuthTokenEntrypoints({ parent: account.base })))

export const TokensScreen: FC = () => <ConnectedAccessTokensPanel
  usageHint="curl -H 'Authorization: Bearer <token>' https://api.example.com/v1/me"
/>
```

Pass `aliases` when the routes are mounted under an application's own names, and render
`AccessTokensPanel` directly when the application owns the transport.

## Translations

Strings are registered at the library tier as `lib : auth-token.panel.*` in all seven supported
languages. An application overrides any of them by registering the same resource at the app tier —
the namespace has to be said out loud, because `i18nHelper.addI18nApp` defaults it to the resource name:

```ts
import { i18nHelper, LIB_NAMESPACE } from '@owlmeans/i18n'

i18nHelper.addI18nApp('en', 'auth-token', { panel: { title: 'API keys' } }, { ns: LIB_NAMESPACE })
```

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
