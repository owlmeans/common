# @owlmeans/client-i18n

React i18next adapter that loads translations registered via `@owlmeans/i18n` into react-i18next.

## Overview

- `I18nContext` — React provider component that creates the document's i18next instance from the client config; bundles registered with `@owlmeans/i18n` are loaded into it lazily by the hooks
- `useI18nApp(appName?, prefix?)` — hook that returns a translation function for the app's strings (resource and namespace `appName`, defaulting to the context's `cfg.service`)
- `useI18nLib(libName, prefix?)` — hook for a library's strings (namespace `lib`)
- `useI18n(resource, ns?, prefix?)` — low-level hook with an explicit namespace; `useLanguage()` returns `[currentLng, setLng]`
- Bridges `@owlmeans/i18n`'s storage format to react-i18next's resource bundles

## Installation

```bash
bun add @owlmeans/client-i18n@^0.2.6-alpha.0
```

## Usage

Wrap the app with the i18n provider:

```typescript
import { I18nContext } from '@owlmeans/client-i18n'

function App() {
  return (
    <I18nContext config={clientConfig}>
      <AppContent />
    </I18nContext>
  )
}
```

Translate strings in a component:

```typescript
import { useI18nApp } from '@owlmeans/client-i18n'

function ProjectTitle({ titleKey }: { titleKey: string }) {
  const t = useI18nApp('my-web')
  return <h1>{t(titleKey)}</h1>
}
```

## API

### `I18nContext`

React provider component. Props: `config: ClientConfig` (its optional `i18n` section sets the
supported and fallback languages), `children: ReactNode`.

### `useI18nApp(appName?, prefix?): TFunction`

Returns a react-i18next `t()` function for app-tier strings: resource and namespace are `appName`,
which defaults to the context's `cfg.service`; `prefix` narrows the key prefix.

### `useI18nLib(libName, prefix?): TFunction`

Returns a `t()` function for a library's strings registered with `i18nHelper.addI18nLib`
(namespace `lib`).

## Related Packages

- [`@owlmeans/i18n`](../i18n) — `i18nHelper.addI18nApp` / `i18nHelper.addI18nLib` to register translations before render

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
