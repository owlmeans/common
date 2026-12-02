---
name: auth
description: How to use @owlmeans/auth — the core authentication and authorization vocabulary shared by server and client, covering the Auth / AuthPayload / AuthCredentials types, the AuthRole and AuthenticationType enums, the error hierarchy (AuthUnknown, AuthenFailed, AuthForbidden …), the request JSON schemas, the entrypoint aliases, and authHelper.entitySlugOf for reading the organization entity off a token. Auto-invoked when importing auth types, errors, schemas or constants, or when working with request authentication.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/auth

**Layer:** Core
**Install:** `"@owlmeans/auth": "^0.2.7-alpha.0"` in `dependencies`

Types, enums, errors and schemas only — no services, no wiring. Every other auth package builds on
this vocabulary, so a symbol belongs here exactly when both a server and a browser need to agree on
it.

## Key Exports

### Identity types

| Export | Description |
|--------|-------------|
| `Authorization` | RBAC base: `entitySlug?`, `scopes`, `permissions?`, `attributes?`, `permissioned?`, `denormalized?` |
| `ProfilePayload` | `Authorization` + `groups?` |
| `AuthPayload` | `ProfilePayload` + `type`, `role`, `userId`, `source?`, `profileId?`, `expiresAt?` |
| `AuthCredentials` | `AuthPayload` + `challenge`, `credential`, `publicKey?` — what a client posts to authenticate |
| `Auth` | `AuthPayload` + `token`, `isUser`, `createdAt` — the authenticated identity a guard resolves |
| `Profile` | `ProfilePayload` + `id`, `name`, `credential?`, `secret?` — a stored identity record |
| `Group` | `Authorization` + `id`, `name` |
| `AllowanceRequest` | `Partial<AuthPayload>` with a required `type` — asks for a challenge |
| `AllowanceResponse` | `{ challenge }` |
| `AuthToken` | `{ token }` — the bearer envelope on the wire |
| `PermissionSet` / `Capabilties` / `AttributeSet` | Scope-bound capability shapes |
| `RelyToken` | The rely-handshake token used by wallet/provider flows |

### Enums and constants

| Export | Description |
|--------|-------------|
| `AuthRole` | **String** enum: `User`, `Guest`, `Service`, `System`, `Admin`, `Superuser`, `Blocked` |
| `AuthenticationType` | How identity is proven: `BasicEd25519`, `OneTimeToken`, `Captcha` (`'captcha'`), `WalletDid`, `RelyHandshake`, `WalletConsumer`, `WalletProvider`, `Google` (`'google-oauth'`), `Supervisor` (`'pk-supervisor'`) |
| `AuthroizationType` (sic) | How a request carries authorization: `AuthToken`, `Ed25519BasicToken`, `Ed25519BasicSignature` |
| `AuthenticationStage` | Client-side flow stage: `Error`, `Init`, `Allowence`, `Authenticate`, `Authentication`, `Authenticated` |
| `AUTH_HEADER` / `AUTH_QUERY` | `'authorization'` / `'token'` |
| `ENTITY_QUERY` / `PROFILE_QUERY` | `'entitySlug'` / `'profile'` |
| `ALL_SCOPES` / `AUTH_SCOPE` | `'*'` / `'__auth'` |
| `INCLUDE`, `EXCLUDE`, `WILDCARD`, `DELIMITER` | Permission-string grammar |
| `GUEST_ID`, `RELY_3RD` | Reserved ids |
| `AUTHEN`, `AUTHEN_INIT`, `AUTHEN_AUTHEN`, `AUTHEN_RELY` | Backend entrypoint aliases |
| `CAUTHEN`, `CAUTHEN_AUTHEN`, `CAUTHEN_AUTHEN_DEFAULT`, `CAUTHEN_AUTHEN_TYPED`, `CAUTHEN_FLOW_ENTER` | Front-end entrypoint aliases |
| `DISPATCHER`, `DISPATCHER_AUTHEN`, `DISPATCHER_SURROGATE` | Dispatcher and surrogate-window entrypoint aliases |
| `CAPTCHA_GUARD` | `'guard:captcha'` — the guard alias of a route a captcha-proven guest may call once (`makeCaptchaGuard` in `@owlmeans/server-auth`) |

### Errors

`AuthError` is the root; everything below is a subclass and every class is i18n-aware through
`@owlmeans/error`.

| Error | Raise it when |
|-------|---------------|
| `AuthUnknown` | The thing being authenticated is not known at all — an unregistered plugin type, a method a gate refuses, a request whose auth state is missing. Declares `httpStatus = 400`: the caller's request, never a 500 |
| `AuthManagerError` | The auth manager itself failed |
| `AuthManagerUnsupported` | The manager cannot serve this request shape |
| `AuthenFailed` | Authentication was attempted and rejected (bad challenge, bad code, bad signature) |
| `AuthRefused` | A sign-in understood and refused for THIS person — a banned account (`account:disabled`), the app's access blocked (`profile:disabled`), a deployment's own refusal (`new AuthRefused('operator:refused')`). Extends `AuthenFailed` with the same message (`auth:manager:authen:<code>`); declares `httpStatus = 403`, and `@owlmeans/server-api` marks it `X-OwlMeans-Denial: access-denied`, production exposure included |
| `AuthenExists` | The identity being registered already exists |
| `AuthenPayloadError` | A required credential field is missing |
| `AuthenSignatureError` | The Ed25519 guard refuses a request signature: a malformed header (`signature`), a timestamp that is not an exact ISO instant (`timestamp`), a missing or replayed nonce (`nonce`), a signature outside its window (`expired`). Extends `AuthenPayloadError` with the same message (`auth:manager:authen:payload:<reason>`); declares `httpStatus = 401`, so `@owlmeans/server-api` answers it like a signature that fails to verify |
| `AuthPluginError` / `TypeMissmatchError` | A plugin misbehaved / was handed the wrong type |
| `AuthorizationError` | Authenticated, but the request carries no usable authorization |
| `AuthForbidden` | Authenticated and understood — and not allowed |
| `ProfileError` / `ProfileConsistencyError` | A profile is missing or internally inconsistent |

### Schemas and helpers

| Export | Description |
|--------|-------------|
| `AuthorizationSchema`, `ProfilePayloadSchema`, `AuthPayloadSchema` | Payload validation; `AuthPayloadSchema.required` is `['scopes', 'role', 'type']` |
| `PartialAuthPayloadSchema`, `AllowanceRequestSchema` | The `/authentication/init` body |
| `AuthCredentialsSchema` | The `/authentication/authenticate` body — spreads `AuthPayloadSchema.required`, so `type`, `role` and `scopes` are mandatory on every authenticate call |
| `AuthSchema`, `AuthTokenSchema`, `OptionalAuthTokenSchema` | Resolved auth and bearer-token bodies |
| `ProfileSchema`, `RelyChallengeSchema`, `PermissionSetSchema`, `AttributeSetSchema`, `CapabiltiesSchema` | Record and permission schemas |
| `ScopeValueSchema`, `PermissionValueSchema`, `ResourceValueSchema`, `AttributeValueSchema`, `EntitySlugValueSchema`, `GroupValueSchema`, `TypeNameSchema`, `EnumValueSchema`, `IdValueSchema`, `DateSchema`, `AuthRoleSchema` | Reusable scalar schemas |
| `authHelper.entitySlugOf(payload)` | The organization entity carried by an auth payload — its `entitySlug`, falling back to an `entityId` the payload may carry instead — see below |
| `authHelper.verifyAuth`, `authHelper.verifyAuthCredentials` | Validate against `AuthSchema` / `AuthCredentialsSchema` |
| `authHelper.isAuth`, `authHelper.isAuthCredentials`, `authHelper.isAuthToken` | Type guards |
| `buildSupervisorPayload`, `SupervisorCredentialPayload` | The payload the PK supervisor login signs — see the `supervisor-auth` skill |

`AuthTokenSchema` caps `token` at 1024 characters. A route that accepts a token wrapping a full
credential envelope needs its own wider schema.

## The organization entity on a token

`entitySlug` is the organization-entity value this package declares: `Authorization.entitySlug`,
the renameable, human-readable name of the customer organization, and what travels in tokens, URLs,
query params and request bodies. No `entityId` is declared on any type here — the stable record id
an implementation stores its rows against belongs to whichever package owns the organization
registry, and is resolved from the slug at the server boundary.

Read the value through `authHelper.entitySlugOf()` rather than off the field. A token is signed once
and then read for as long as it lives, across deployments, and the helper absorbs that spread: when
`entitySlug` is absent it returns an `entityId` the payload carries instead, so a payload that names
the organization under either field resolves through one code path. That fallback is why the helper
is the only supported way to get the value out of a payload:

```typescript
import { authHelper } from '@owlmeans/auth'

const slug = authHelper.entitySlugOf(req.auth)   // string | undefined
```

Because of that fallback the result is not guaranteed to be a slug: a payload carrying only
`entityId` yields that id. Treat it as an opaque organization key, never as a name to compose from
and never as a database key written directly — `@owlmeans/auth-common`'s
`makeEntityScope(req).entityKeyOf()` / `.requireEntityKey()` give storage keys, and they prefer the
resolved id; a user-facing name wants the resolved entity's current slug.

## AuthRole is a string enum

Always use the members; a numeric literal does not compile.

```typescript
import { AuthRole } from '@owlmeans/auth'
import type { AuthCredentials } from '@owlmeans/auth'

const creds: AuthCredentials = { role: AuthRole.User, /* … */ } as AuthCredentials
```

## Usage

Throw from a handler when the request is missing the identity it needs:

```typescript
import { AuthUnknown, authHelper } from '@owlmeans/auth'
import { handlers } from '@owlmeans/server-app'

export const list = handlers<Context>().request(projectProtocols.list, async (req, context) => {
  const slug = authHelper.entitySlugOf(req.auth)
  if (slug == null) throw new AuthUnknown('entity')

  return await listProjects(context, slug)
})
```

Rules of thumb:

- A gate that decides "not allowed" throws `AuthForbidden` (403); a handler that finds no identity
  to act on, or a sign-in naming a method nobody serves, throws `AuthUnknown` (400); a failed
  credential check throws `AuthenFailed`; a sign-in refused for who the person is (retrying with the
  same account changes nothing) throws `AuthRefused`, so a browser can tell it from a failed attempt
  (`loginFailureHelper`, `@owlmeans/client-auth`). `@owlmeans/server-api` maps the authorization family to
  401/403 before reading a class's declared `httpStatus`, so `AuthUnknown`'s 400 never masks them.
- Keep ownership rules out of this package. Downstream apps compose `@owlmeans/entrypoint` gates or
  handler-level checks around these types.
- WebSocket wiring uses `Auth`, `AuthToken` and `AuthenticationStage` to move a token-bearing
  connection into an authenticated state.
- `AuthenticationType.Captcha` proves a solved challenge, never a person: its token is a guest
  (`GUEST_ID`, `AuthRole.Guest`, `[AUTH_SCOPE]`), travels as `Authorization: CAPTCHA <token>`, is
  accepted only by a route guarded with `CAPTCHA_GUARD`, and never becomes a session. Which captcha
  provider judged it is the server's business (`@owlmeans/captcha`); the provider's config records
  live in its own package, never here.
- A provider login (Google/OIDC, OTP, supervisor) ultimately produces an ordinary `AuthPayload` with
  `userId`, `profileId`, `entitySlug` and `scopes`; `@owlmeans/server-auth-identity` stores the local
  identity behind it and returns that payload.

## Depends On

- `@owlmeans/error` — every error class extends `ResilientError`, which is what makes the messages
  translatable and re-throwable across the wire
- `ajv-formats` — date/time formats for the `verify*` helpers
- `ajv` — a **peer** dependency (`"*"`), not a direct one: `authHelper.verifyAuth` /
  `authHelper.verifyAuthCredentials` construct `new Ajv({ strict: false })`. Install it alongside
  this package, or those two helpers fail to resolve.
