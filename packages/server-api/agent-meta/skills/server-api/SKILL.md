---
name: server-api
description: Implement HTTP entrypoint protocols with @owlmeans/server-api handlers<Context>().body(), params(), request(), and streamedBody() for a streamed (raw octet-stream) upload route. Load before writing an API handler or an upload endpoint.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/server-api

**Install:** `bun add @owlmeans/server-api@^0.2.8`

Make handlers from the protocol declaration so input and output types stay coupled to the shared
contract:

```ts
const api = handlers<AppContext>()

const create = api.body(projectProtocols.create, async (body, context, request) =>
  context.projects.create(body, request.auth)
)

const get = api.params(projectProtocols.get, async ({ id }, context) =>
  context.projects.get(id)
)

const search = api.request(projectProtocols.search, async (request, context) =>
  context.projects.search(request.query)
)

export const serverBindings = [
  bind(projectProtocols.create, create),
  bind(projectProtocols.get, get),
  bind(projectProtocols.search, search),
]
```

`body` and `params` are available only for a protocol declaring that section. `request` works for
any protocol and receives all its typed sections plus request metadata. A successful callback
return resolves the entrypoint with `EntrypointOutcome.Ok`; a thrown error rejects it.

A body contract may be a scalar (`schema<string>({ type: 'string' })`, a number, a boolean): the
server's JSON parser takes any JSON value, so `"abc"`, `42` or `false` reach the handler as that
value. An unquoted string or an empty body under `application/json` is invalid JSON and answers
400 before the handler runs — `@owlmeans/api` never sends either (it quotes a scalar body).
`tests/json-body.spec.ts` runs it through `appendApiServer`.

## Wrap exactly once

A handler is wrapped by `handlers<Context>()` exactly once — either shape above (create the bound
handler and bind it directly) is correct on its own. Never combine them: a handler module that
already exports a bound handler must be bound directly, not wrapped again where it is bound.

```ts
// WRONG — bound once in the handler module, wrapped a second time here
export const create = api.body(projectProtocols.create, async (body, context) => ...)
bind(projectProtocols.create, api.body(projectProtocols.create, create))
```

`tsc` rejects the double wrap (`TS2345 "Argument of type 'BoundEntrypointHandler<…>' is not
assignable"`). At runtime, `body`/`params`/`request` return an already-bound handler for the SAME
protocol unchanged, with a one-time warning; anything else that is not a plain function fails only
that one route with `HandlerMisconfiguredError`, instead of the opaque
`TypeError: handler is not a function`.

## The status a thrown error answers

A thrown error (or a rejected response) is answered with a body chosen by the exposure (§ Error
exposure) and a status from `httpErrorHelper.errorStatus(error)` (`./utils`), resolved in this order:

| Error | Status |
|---|---|
| `AuthForbidden`, `AccessError` or a subclass — by class or registered type name | 403 |
| `AuthorizationError`, `AuthFailedError` or a subclass — by class or registered type name | 401 |
| a class declaring `static httpStatus` as an integer 400–499, or 500–599 with `static allowServerErrorStatus = true` | that status |
| anything else, including a 5xx declared without the opt-in | 500 |

- **A refusal of the caller's condition declares its status; a fault declares nothing.** 400 a
  malformed request, 402 an unpaid balance or plan, 404 an addressed target that does not exist
  (or is another organization's), 409 a target whose current state conflicts, 422 content or a body
  that is understood and refused — and a missing configuration, a broken peer, a timeout or a bug
  stays 500, because monitoring, logs, proxies and retry logic read a 5xx as the server failing.
  The table and the leaf-class rule are the `error` skill's.
- The storage refusals of `@owlmeans/resource` declare theirs: `UnknownRecordError` answers 404,
  `RecordExists` 409, every other `ResourceError` 500 — so a handler that lets a `get()` miss
  escape answers 404, and one reading a row the request did not address uses `load` instead.
- Declare it on the class: `public static httpStatus = 409` (`override` only when an ancestor
  already declares one). The declaration is structural — the package declaring an error never
  imports `@owlmeans/server-api` — and a static property is inherited, so a subclass answers its
  nearest declaring ancestor's status and redeclares to change it.
- The auth branches win over a declaration, in that order (`AuthForbidden extends
  AuthorizationError`, so 403 is tested first). An entitlement or permission refusal extends
  `AuthForbidden` rather than declaring 403.
- `httpErrorHelper.handleError` resolves the status on the error AS THROWN first, and asks the ENSURED
  (`ResilientError.ensure`) error only when that answers 500. The thrown object is the one whose
  class is certainly what was raised; the rebuild is what gives a status to a marshalled error that
  crossed a hop as a plain `Error`. `ensure` returns an error from any `@owlmeans/error` copy
  untouched, so a development body keeps the thrown class's `type` (`AuthFailedError|||api:auth:…`) even in a
  process holding duplicate module copies (`bun --preserve-symlinks`). `payloadHelper.executeResponse` ensures
  nothing and answers the rejected error's status. `@owlmeans/server-socket` answers an upgrade
  through the same `httpErrorHelper.handleError`.
- An auth family is recognised by `instanceof` OR by an exact registered type name — the instance's
  `type` or any static `typeName` on its constructor chain — so a class from another module copy
  answers the same status. Match whole names, never substrings: a subclass's `typeName` does not
  reliably embed its parent's (`EntitlementRefusal` extends `AuthForbidden`). A declared
  `httpStatus` is a structural static read and survives duplicate copies as it is.
- **A refusal the client must act on is a typed class with its own distinct 4xx.** A typed 4xx is
  rebuilt into its class in production too (§ Error exposure); the status alone is what a client
  still has when a body lost the class (an older server, a proxy's page) — so keep it distinct. Nothing in the
  framework treats a 404 specially — a missing route is a Fastify JSON body the client turns into
  a 404 `ApiStatusError`.

## The boot hold, and how a process leaves

`holdApiPort(cfg, { okPath, payload })` binds the service's port before the context initializes and answers the
health path until `release()` hands the socket to `listen()`. `listen()` is also what ends a serving process: on
SIGTERM it closes the server and exits 0.

A process that serves no routes (a queue worker) never releases its hold — the hold is its health endpoint for
life, and nothing of `listen()` runs. It passes **`leave`**: what stops its work, awaited on SIGTERM before the hold
closes and the process exits 0 (a failure in it is logged; the process still exits). Without `leave` the signal is
not the hold's, the hold keeps the event loop alive, and the process ends only when its supervisor kills it.
`release()` takes the signal binding off again. `tests/hold-leave.spec.ts` runs the three cases as real processes.

## Streamed request bodies

One file per request as a raw body: the route declares `streamBody()` (`@owlmeans/route`) in its
`protocolOptions`, the contract types the body `typed<BinaryBody>()` (no schema), the handler reads
it with `streamedBody(request)` — never `request.original`:

```ts
export const materialProtocols = {
  upload: protocol(
    route('material:upload', '/materials/:id/file', backend({
      method: RouteMethod.PUT, protocolOptions: streamBody({ maxBytes: 12 * MiB }), // types?: ['application/pdf']
    })),
    contract.request({ params: typed<{ id: string }>(IdSchema), body: typed<BinaryBody>() }, typed<Material>()),
    { guards: DEFAULT_GUARD },
  ),
}

const upload = api.request(materialProtocols.upload, async (request, context) => {
  const { stream, length, type } = streamedBody(request) // Node Readable; Content-Length when sent
  return context.materials().receive(request.params.id, stream, { length, type })
})
```

Client: `ep.call({ params, body: file, onUploadProgress })` (`/client-entrypoint`, `/api`). Over
`maxBytes` → 413 (declared length: before reading), undeclared type → 415, client abort → the
stream errors; other routes are untouched. Details: [streamed-body](parts/streamed-body.md). Files
and folders a person uploads — sessions, limits, verification, archives — are `/server-upload` over
the `/upload` tree, which builds on exactly this route.

## Logging

The server logs through `@owlmeans/log`, not a second pino, and **never with what a caller sent**: a
request body, its raw form (`rawBody`), multipart fields and file bytes, headers (authorization,
cookies) and query strings never reach a record. Two seams in `utils/log.ts` (`fastifyLogUtils`) hold
that for every record Fastify or a plugin writes:

| Seam | What it does |
|---|---|
| `loggerInstance` — the pino-shaped adapter (scope `http`) | every record's data passes `safeData`: a request object becomes `{ method, path }`, a reply `{ statusCode }`, bytes `[Buffer N bytes]`, any other class instance `[Name]`; the keys `body`, `rawBody`, `payload`, `files`, `file`, `headers`, `rawHeaders`, `query`, `querystring`, `cookies`, `cookie`, `authorization` are dropped at every depth (a number or boolean under them stays); every string — the message too — loses the query of a URL it names. Fastify's own pino serializers are ignored |
| `logController` — a subclass of Fastify's `LogController` (5.12+; Fastify accepts only an instance of its class) | no per-request pair; a request the default error handler answers — a body the route schema refuses, an unparsable payload, a size or multipart limit, an error thrown by an intermediate's `preHandler` — goes to `failure`; a missing route is one debug `Route not found` with method and path |

A request is one `debug` record from `onResponse` (method, path without the query, status, ms). A
failed request is logged once — by `httpErrorHelper.handleError` for a handler's error, by the log
controller for one Fastify answers itself — through `fastifyLogUtils.failure`, by what its status
means: **5xx → `error`** (the error with its stack, the incident id when there is one), **403 → `warn`,
`event: 'access.forbidden'`**, 401 → `debug`, `event: 'auth.refused'`, any other 4xx → `debug`
`Request refused` with `code` (`FST_ERR_VALIDATION`, …) and message. Method, path and status only — a
schema refusal therefore writes nothing at info. The response a refusal answers is Fastify's own
(`{ statusCode, code, error, message }`), unchanged. The level and format come from `cfg.log`
(`/log`); access lines at info are `cfg.log.debug: 'http'`. `tests/log-redaction.spec.ts` posts a
schema-refused JSON and multipart body with a marker, an authorization header, a cookie and a query
token, and asserts no record and no written line holds any of them.

## Error exposure

An exact `AuthForbidden`, `AccessError` or `AuthRefused` (a sign-in refused for this person: a
banned account, blocked access, a deployment's own refusal — its declared 403) answers with
`X-OwlMeans-Denial: access-denied`, exposed through CORS. The match is by exact registered type:
subclasses such as entitlement refusals do not get this marker. The marker survives production
exposure so browser clients can present a permission or refusal message while keeping diagnostic
bodies private.

`httpErrorHelper.handleError` always assigns an incident UUID, attaches it to the logged error and returns it in the
`X-Incident-ID` response header (`INCIDENT_ID_HEADER` in `./utils`, the same name and value
`@owlmeans/api` exports; exposed through CORS).

- **Production (the default):** a TYPED REFUSAL — a registered `ResilientError` class (any type
  but the bare `ResilientError`) answering 4xx — goes out as its marshalled type and message with an
  EMPTY stack and the incident id (`Type|||message|||<empty>|||<id>`), so the client rebuilds it into
  its class and reads its marker and packed fields exactly as in development. A FAULT — a 5xx
  (declared ones included), or an untyped error under any status — carries ONLY the incident id; its
  message and stack stay in the server log under the id.
- **Development** (an explicit `cfg.http.errors.exposure = 'development'`): every error in its
  typed marshalled form with message and stack, which the client rebuilds into its class.
- A refusal's message is therefore wire content in production: never put a secret, an `entityId`
  or another organization's data into a 4xx class's message — a fault (500) for anything internal.
- A client reads a body that lost its class (a fault, an older server, a proxy) with `@owlmeans/api`'s
  `./status` subpath: `apiStatusHelper.httpStatusOf(e)` (the status a 428 or 409 is acted on by)
  and `.incidentIdOf(e)` (the id a person reports). Tell a client to report the incident id.

Do not use unbound compatibility handler wrappers. For a WebSocket route use
`@owlmeans/server-socket`'s `connection(protocol, callback)`.

## Parts

| Part | Load it when |
|---|---|
| [streamed-body](parts/streamed-body.md) | declaring or serving an upload route (`streamBody`, `streamedBody`), or reading its limits and refusals |
