# @owlmeans/api

HTTP API client service for OwlMeans client contexts — carries entrypoint calls with auth token injection.

## Overview

- `createApiService(alias?)` — creates an HTTP API client service
- `appendApiClient(ctx, alias?)` — registers the API client in the context
- `ApiClient` — the service interface; its `handler` performs an entrypoint's HTTP request (any `RouteMethod`: `GET`/`POST`/`PATCH`/`PUT`/`DELETE`)
- Error classes: `ApiError`, `ApiClientError`, `ServerCrashedError`, `ServerAuthError`, `ApiStatusError`

## Installation

```bash
bun add @owlmeans/api@^0.2.6-alpha.0
```

## Usage

The API client is registered automatically by `@owlmeans/web-client`'s `makeContext`. Direct use is only needed for custom setups:

```typescript
import { appendApiClient } from '@owlmeans/api'

appendApiClient(context)
```

HTTP status constants:

```typescript
import { OK, CREATED, UNAUTHORIZED_ERROR, FORBIDDEN_ERROR } from '@owlmeans/api'
```

## API

### `createApiService(alias?): ApiClient`

Creates an HTTP client service. `alias` defaults to `DEFAULT_ALIAS` (`'web-client'`).

### `appendApiClient<C, T>(ctx, alias?): T`

Registers the API client in the context.

### Request bodies

Objects and arrays go as JSON. A string, number or boolean body on a `POST` without a
`content-type`, or under a JSON `content-type` on any method, is `JSON.stringify`'d, so the server
parses back the same value (`'abc'` travels as `"abc"`). A string that already is JSON text is sent
as it is — except under a `type: 'string'` body contract, where only a JSON string literal counts
as serialized and `'123'` arrives as the string `'123'`.

A binary body — a `Blob`/`File`, an `ArrayBuffer`, a typed array or `Buffer`, a Node `Readable` —
is sent as raw bytes under the call's `content-type`, else the first type a streamed-body route
declares (`streamBody()` of `@owlmeans/route`), else `application/octet-stream`. It works from a
browser and from Bun/Node, where `Content-Length` is set whenever the size is known.

### Progress, timeout and abort

`onUploadProgress` and `onDownloadProgress` on a call receive `{ loaded, total?, progress?, bytes,
rate?, estimated? }`; `timeout` (ms) and `signal` bound and cancel the round trip.

```typescript
const material = await context.entrypoint(materialProtocols.upload).call({
  params: { id }, body: file,
  onUploadProgress: ({ loaded, total }) => setProgress(total != null ? loaded / total : 0),
  timeout: 120_000, signal: controller.signal,
})
```

### Error Classes

- `ApiError` — base API error
- `ApiClientError` — a request the peer answered with a failure; carries the answered `status` and the server's `incidentId` (a bare 403 arrives as an `ApiClientError` with the `api:client:forbidden` marker)
- `ServerCrashedError` — 500 response
- `ServerAuthError` — 401 response. A 401 clears the caller's session only when the request presented a session credential; a request signed under the Ed25519 signature scheme (`BED255_AUTH_SCHEME` from `@owlmeans/auth-common`) and a server context without a session service are left alone
- `ApiStatusError` — any other non-2xx status without a typed error in the body

### Constants

`DEFAULT_ALIAS`, `OK`, `CREATED`, `ACCEPTED`, `FINISHED`, `UNAUTHORIZED_ERROR`, `FORBIDDEN_ERROR`, `SERVER_ERROR`, `INCIDENT_ID_HEADER`

## Related Packages

- [`@owlmeans/client-entrypoint`](../client-entrypoint) — bound protocols use this service to make requests
- [`@owlmeans/web-client`](../web-client) — registers this service via `makeContext`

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
