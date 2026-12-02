# @owlmeans/wled

Whitelabel ("wled") core — shared types, schemas, and entrypoint declarations for organization-entity-specific branding/content.

## Overview

- `WL_PROVIDE` / `WL_PROVIDE_PATH` — entrypoint alias and path for the whitelabel provide endpoint
- `WL_TYPE_COMPANY_INFO`, `WL_TYPE_STYLES`, `WL_TYPE_MEDIA`, `WL_TYPE_DNS` — whitelabel content type discriminators
- Type definitions: `CompanyInfo`, `CustomStyles`, `CustomColors`, `CustomFont`, `CustomMedia`, `CustomBrand`, `ProvideParams`, `ProvidedWL<T>`
- `wledEntrypoints.provide` — immutable protocol for `GET /wl/provide/:entity`
- AJV schemas exported from the root entry (e.g., `ProvideParamsSchema`)

## Installation

```bash
bun add @owlmeans/wled@^0.2.6-alpha.0
```

## Usage

Use the shared protocol declaration and types when wiring server- and web-side whitelabel features:

```typescript
import { wledEntrypoints } from '@owlmeans/wled'
import type { ProvidedWL, CompanyInfo, CustomStyles } from '@owlmeans/wled'
```

Tag a provided whitelabel section with its content type discriminator:

```typescript
import { WL_TYPE_COMPANY_INFO } from '@owlmeans/wled'
import type { CompanyInfo, ProvidedWL } from '@owlmeans/wled'

const section: ProvidedWL<CompanyInfo> = { ...companyInfo, type: WL_TYPE_COMPANY_INFO, exists: true }
```

The actual server handlers live in `@owlmeans/server-wl`; web UI in `@owlmeans/web-wl` / `@owlmeans/client-wl`.

## API

### Constants

- `WL_PROVIDE` — `'wl-provide'`
- `WL_PROVIDE_PATH` — `'/wl/provide/:entity'`
- `WL_TYPE_COMPANY_INFO` — `'company-info'`
- `WL_TYPE_STYLES` — `'styles'`
- `WL_TYPE_MEDIA` — `'media'`
- `WL_TYPE_DNS` — `'dns'`

### Types

`CompanyInfo`, `CustomStyles`, `CustomColors`, `CustomFont`, `CustomMedia`, `CustomBrand`, `ProvideParams`, `ProvidedWL<T>` — re-exported at the root entry.

### `wledEntrypoints`

Immutable protocol tree with one declaration: `provide` is `GET /wl/provide/:entity` (alias
`WL_PROVIDE`) with a `params` filter using `ProvideParamsSchema`. Server and browser packages bind
that exact object into their own local binding lists.

### Schemas

AJV schemas for whitelabel records, exported from the root entry: `CompanyInfoSchema`,
`CustomFontSchema`, `ColorSchema`, `CustomColorsSchema`, `CustomStylesSchema`, `ProvideParamsSchema`.

## Related Packages

- [`@owlmeans/server-wl`](../server-wl) — server-side whitelabel bindings
- [`@owlmeans/web-wl`](../web-wl) — web UI components for whitelabel content
- [`@owlmeans/client-wl`](../client-wl) — client-side whitelabel placeholder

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
