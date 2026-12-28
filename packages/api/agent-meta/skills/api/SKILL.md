---
name: api
description: How to use @owlmeans/api — the axios-based HTTP client service that carries entrypoint calls between services, its status-to-outcome mapping, typed transport and network errors (the ./status subpath), the retry engine with its browser and server policies and the network status it reports into, per-request timeout/abort/retry/poll, upload/download progress, and binary bodies for streamed-body routes. Auto-invoked when importing the API client, reading a failed call's status, retrying or polling a call, uploading a file, or when ctx.entrypoint(...).call() under the hood is involved.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/api

**Layer:** Core
**Install:** `"@owlmeans/api": "^0.2.8"` in `dependencies`

## Key Exports

| Export | Description |
|--------|-------------|
| `createApiService(alias?)` | Factory for the HTTP client service (axios) |
| `appendApiClient(ctx, alias?)` | Register it and make it the context's default `webService` when none is set |
| `ApiClient` | Service interface — a single `handler(req, reply)` |
| `ApiError`, `ApiClientError`, `ServerCrashedError`, `ServerAuthError`, `ApiStatusError` | Typed transport errors; an `ApiClientError` carries the answered `status` and the server's `incidentId` |
| `ApiNetworkError`, `ApiUnavailableError` | No answer (`api:network:<CODE>`, keeps `code` and `cause`) · an infrastructure 408/502/503/504 (`api:client:status:<n>`, an answer — never retried); both carry `attempts` and `skipped` |
| `apiStatusHelper` (`httpStatusOf`, `incidentIdOf`, `isAccessDenied`, `isIncidentBody`, `isTransient`), `parseClientMarker`, `API_CLIENT_MARKER`, `API_STATUS_MARKER`, `API_NETWORK_MARKER` | Read a failure's HTTP status, incident id, IAM denial marker and whether it was a connectivity failure (also the `./status` subpath) |
| `appendApiRetry(ctx, policy)`, `apiRetryHelper`, `BROWSER_RETRY_POLICY`, `SERVER_RETRY_POLICY`, `API_NETWORK_STATUS`, `NetworkStatusReporter`, `RetryPolicy`, `HttpClientSettings` | The retry engine and the reporter contract — [retry](parts/retry.md) |
| Constants | Status codes (`OK`, `CREATED`, `ACCEPTED`, `FINISHED`, `UNAUTHORIZED_ERROR`, `FORBIDDEN_ERROR`, `SERVER_ERROR`), `INCIDENT_ID_HEADER` (`X-Incident-ID`), `DEFAULT_ALIAS` (`web-client`) |

Importing the package registers both network failures' phrases in the shared `errors` i18n lib.

Subpath `./status` — `apiStatusHelper` (`httpStatusOf`, `incidentIdOf`, `isAccessDenied`,
`isIncidentBody`), `parseClientMarker`, the markers and `INCIDENT_ID_HEADER`, importing only
`@owlmeans/error`: a browser package reads a status without pulling axios in.

`apiStatusHelper.isAccessDenied(error)` requires the server's `X-OwlMeans-Denial: access-denied`
marker and a 403 (entitlement and other refusals use 403 too); the client stamps the marker on its
rejection even under production error exposure.

## How a call is carried

`ep.call(...)` / `ep.invoke(...)` hand the request to a transport service registered under
`transportAlias(protocol)` when there is one, otherwise to this client over HTTP; the caller's line
is the same either way.

When it is this client, the entrypoint answers where it lives — `path()` for the path, `address()` for
host, port, base, protocol and whether the hop is TLS — and `makeSecurityHelper` assembles the URL from
that. A per-request `host`, `base` or `unsecure` still overrides it. `:params` come from
`request.params` and a missing one is a `SyntaxError`, not a literal `:id` in the URL.

A request already `canceled` is dropped without a round trip.

## Per-request controls

These live on the request the caller passes and are forwarded to the transport:

- `timeout` — milliseconds for the single round trip; omitted or `0` means no timeout, so a stuck
  peer hangs forever unless a caller bounds it.
- `signal` — an `AbortSignal`, which aborts the request in flight and any retry backoff.
- `retry` — `false`: one attempt, nothing reported; `true`: the caller vouches a non-GET call cannot do
  anything twice; `{ retries?, idempotent? }`. `poll` — a poll's tick: one attempt, a lost connection
  reported as a skipped poll and its error marked `skipped`. Only a failed connection is ever retried. Both stay in-process (never on the wire); see
  [retry](parts/retry.md).
- `headers` — `application/x-www-form-urlencoded` serializes the body through `qs`; any other
  `content-type` the caller sets is kept.
- `onUploadProgress` / `onDownloadProgress` — a `TransferProgressListener` (`@owlmeans/entrypoint`)
  with `{ loaded, total?, progress?, bytes, rate?, estimated? }` (XHR events in a browser; ≤ ~3/s in
  Bun/Node, the last at `loaded === total`).

## Request bodies

The body travels as JSON the server parses back to the value the caller passed:

| Body | On the wire |
|---|---|
| Object or array | JSON, serialized by axios — as always |
| String, number or boolean on a `POST` with no `content-type` | `content-type: application/json`, `JSON.stringify`'d (`'abc'` → `"abc"`, `42`, `true`) |
| String, number or boolean under a JSON `content-type` (`application/json`, `*+json`), any method | `JSON.stringify`'d |
| A string that already IS JSON text (`'{"a":1}'`, `'"abc"'`) | Sent as it is — a caller that serialized it itself keeps working |
| Any scalar under another `content-type` (`text/plain`), or with none on a non-`POST` | Untouched |

A **binary body** — a `Blob`/`File`, an `ArrayBuffer`, a typed array or `Buffer`, a Node
`Readable` (anything with `pipe`) — goes out as raw bytes, never serialized: under the call's own
`content-type`, else the first type a streamed-body route declares (`streamBodyOf`, `@owlmeans/route`),
else `application/octet-stream`. A typed array is narrowed to its own bytes (axios would send its
whole underlying `ArrayBuffer`); a `Blob` of another type is re-typed so Node's adapter does not put
the blob's type on the wire; `maxRedirects: 0`, so the redirect follower never keeps a copy of the
upload. `Content-Length` is set from a `Buffer`, `ArrayBuffer` or `Blob` (in a browser XHR sets it);
a `Readable` goes chunked unless the call sets one. Works in a browser (XHR) and in Bun/Node. A web
`ReadableStream` is not a body axios can send.

Under a body schema of `type: 'string'` (the protocol's contract, read from the entrypoint's
`filter.body`) a string is always a value: `'123'`, `'true'` or `'{…}'` arrive as those strings,
and only a JSON string literal counts as pre-serialized. Without a string contract a string that
parses as JSON is taken as serialized, so send a plain string that looks like JSON through a
`type: 'string'` contract. The caller's `headers` object is never rewritten. A bare unquoted string
under `application/json` is invalid JSON — `@owlmeans/server-api` answers it 400 — which is why it
is never sent.

## Reading the answer

`validateStatus` is `() => true`, so **no status throws**: every answer the peer sends, 4xx and 5xx
included, comes back and is mapped here.

| Status | Result |
|--------|--------|
| 200 / 202 | Resolves with the body and an `Ok` / `Accepted` outcome |
| 201 / 204 | Resolves with the body, or with the response headers when the body is empty |
| any other | Rejects |

The body is read as JSON, else as text. A route declared `binaryAnswer()` (`/route`) resolves a 2xx with the body's bytes as
a `Uint8Array`; its refusals are read as every other route's.

Every rejection keeps the HTTP status and, when the server sent one, its incident id (the
`X-Incident-ID` header, read from `AxiosHeaders` or a plain object, else a bare UUID body — a
browser reads that header cross-origin only when the server exposes it, the body covers the rest):

| Body | Rejects with |
|---|---|
| The marshaled `ResilientError` (carries the separator) — every development body, and a production typed 4xx refusal (empty stack) | The original class, rebuilt through the registry, stamped `responseStatus` and `incidentId` |
| A bare incident UUID (a production fault, an older server); also proxy HTML, framework JSON, anything else | `ServerCrashedError` `api:client:crashed:<id>` (500) · `ServerAuthError` `api:client:auth:<id>` (401) · `ApiClientError` `api:client:forbidden[:<id>]` (403) · `ApiUnavailableError` `api:client:status:<n>` (408/502/503/504 with no incident id: the proxy or gateway, not the app) · `ApiStatusError` `api:client:status:<n>[:<id>]` (every other status) |

An `@owlmeans/server-api` boundary in production exposure sends a typed 4xx refusal without its
stack (its class reaches the browser) and a fault as the incident id ALONE; a body that lost the class
still carries the status. Read it with
`apiStatusHelper.httpStatusOf(e)`: the stamped `responseStatus`, else an `ApiClientError`'s parsed
`status`, else a class's declared `httpStatus` (a 4xx; a 5xx only with `allowServerErrorStatus`,
exactly what the server answers), else an `api:client:*` marker in the message or type; `null` when
nothing states one. A consumer that acts on a refusal checks the class/marker AND the status
(`consentRefusalOf(e) || apiStatusHelper.httpStatusOf(e) === 428`). Markers without an id stay as
they were (`api:client:crashed:error`, `api:client:forbidden`). The status and id are rebuilt from
the marker in `finalizeUnmarshal()`, so they survive a marshal. No class of this family declares a
static `httpStatus`: a server that rethrows one still answers 500.

**A failure with no answer at all is a different family.** A refused or reset connection, a DNS
failure or an expired `timeout` rejects with `ApiNetworkError`: its `code` is the axios/Node code
unchanged (`ECONNABORTED` for a timeout, `ECONNREFUSED`, `ENOTFOUND`, …), its message
`api:network:<CODE>` keeps the code matchable by regex, and `cause` is the original error. An aborted
`signal` (`CanceledError` / `ERR_CANCELED`) and a page-unload abort (`ECONNABORTED`, "Request
aborted") stay the raw axios errors, never wrapped or reported. A caller that bounds a call catches
these too — testing for `ApiClientError` alone lets a timeout through as an unhandled rejection;
`apiStatusHelper.isTransient(e)` answers for both new classes, marshalled or not.

An `auth-token-refresh` response header is consumed here: when the context has an auth service, the
rotated token is handed to it, which is what keeps a long session alive without the caller doing
anything. A 401 ends that session only when the request presented a session credential: a request
signed under `BED255_AUTH_SCHEME` (a service's Ed25519 signature) leaves it alone, and a context
whose `auth` service has no `update` (a server's bearer guard) is never touched.

A URL without the call: `apiCallOf(ref).entrypointUrl(req, opts)`
(`@owlmeans/client-entrypoint/utils`) or `ep.url(req, { absolute })`.

## Usage

Most apps don't import this directly — they register it once in their context factory:

```typescript
import { appendApiClient } from '@owlmeans/api'
appendApiClient(context)
```

`appendApiClient` claims `cfg.webService` only when it is unset.

An upload to a streamed-body route (`materialProtocols.upload`, see `/server-api`), from a browser
`File` or from Bun bytes or a stream, with progress, a timeout and an abort:

```typescript
const material = await context.entrypoint(materialProtocols.upload).call({
  params: { id }, body: file,                       // File | Blob | Uint8Array | Buffer | Readable
  onUploadProgress: ({ loaded, total }) => setProgress(total != null ? loaded / total : 0),
  timeout: 120_000, signal: controller.signal,
})
```

## Depends On

- `@owlmeans/context` — services; `@owlmeans/entrypoint`; `@owlmeans/client-route` — `extractParams`
- `@owlmeans/config` — `makeSecurityHelper`, `@owlmeans/client-config` — the config shape
- `@owlmeans/auth-common` — the token-refresh header and the auth service it updates
- `@owlmeans/error`, `@owlmeans/route` — `streamBodyOf` for a streamed-body route's default type
- `@owlmeans/i18n` — the failure phrases, `@owlmeans/log` — retry lines
- `axios`, `qs` (runtime)

## Parts

| Part | Load it when |
|---|---|
| [retry](parts/retry.md) | a call should (not) be retried, a poll's failures, the network status reports, the browser/server policies |
