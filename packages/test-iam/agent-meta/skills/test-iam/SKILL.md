---
name: test-iam
description: How to use @owlmeans/test-iam — a loopback IAM for tests, the real server-oidc-provider over in-memory records with personas instead of people. startIamMock (explicit port; discovery with the runtime IAM API, code flow with PKCE, pairwise subjects, scope-gated permission and organization claims, the runtime IAM API, an accessible persona picker, login_hint and persona-cookie auto-approval), clients.register (replaces the redirect URIs), permissions, personas with their groups, iamService() (an IamService over the same records; groups and the staff sync throw IamUnsupported), identities() for a test kit, save()/state across instances, and iamMockSetupHelper (personas per area kind, redirect URIs per app mount, tenancy config and IAM_TENANCY). Use when a test, a test host or an engine run needs an OIDC provider or the runtime IAM API without a deployed IAM.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/test-iam

**Install:** `bun add -d @owlmeans/test-iam@^0.2.9-rc.0` (dev dependency only)

A loopback IAM: the real `createOidcProviderService` of `@owlmeans/server-oidc-provider` over the
mock's own in-memory records, with personas in place of people. A spec, a test host or an engine run
signs a browser in through it exactly as through the deployed provider — code flow with PKCE, the
platform's claims, the runtime IAM API — so it is a real provider, not an auth mock. It listens on
`127.0.0.1` only (`IAM_MOCK_HOST`). It knows no project contract: a host derives its inputs with
`iamMockSetupHelper` (or the test kit's personas) and hands plain values in.

## Starting

```ts
import { startIamMock } from '@owlmeans/test-iam'

const iam = await startIamMock({
  port: 4180,
  personas: [
    { id: 'owner', label: 'Olivia Owner', email: 'owner@example.test', organization: 'acme', owner: true },
    { id: 'member', label: 'Max Member', email: 'member@example.test', organization: 'acme', groups: ['editors'] },
  ],
  clients: [{ id: 'my-app', entityId: 'acme', redirectUris: ['http://127.0.0.1:3000/dispatcher'] }],
})
iam.issuer      // http://127.0.0.1:4180/oidc
iam.runtimeBase // the runtime IAM API's base, advertised in discovery as owlmeans_iam_api
await iam.stop() // idempotent
```

- **The port is explicit** — there is no free-port default: tokens name the issuer, the issuer names
  the port, and a restored state must come back on the same one. An invalid port throws
  `IamMockError` (`iam-mock:port:<n>`).
- `adminPermission` — the unbound permission whose holder may list every organization of a client
  (`GET <runtime>/organizations/all`). Absent: the restored state's, else `IAM_MOCK_ADMIN_PERMISSION`
  (`project--admin`, the platform's owner marker). Saved with the state.
- The mock runs on bare Fastify with `@fastify/middie` and a `makeBasicContext` context — never
  `server-api`'s server, whose helmet, SIGTERM exit and global log reconfiguration do not suit an
  in-process mock.

## Personas

A persona (`IamMockPersona`) is one of the provider's accounts:

| Field | Meaning |
|---|---|
| `id` | the account the session names, the `login_hint` and the persona cookie's value |
| `label` | the picker button's accessible name |
| `email`, `name` | claims (`name` under `profile`; the label when absent) |
| `organization` | its organization's slug and, in a tenanted client, its home; absent: a personal organization `personal-<id>` it owns |
| `owner` | owns `organization` |
| `groups` | its groups (roles) in `organization` — a role is always named a group here |
| `memberships` | further organizations, each with `owner` and `groups` |
| `permissions` | direct grants: a bare name is a blanket grant for every client; `{ permission, client?, organization?, resources? }` narrows it |
| `disabled` | every sign-in ends in `access_denied` |
| `app` | the app it signs in to, carried into its identity |

`iam.personas` — `add` (replaces one with the same id, memberships and grants included), `get(idOrEmail)`,
`list`, `subjectOf(personaId, clientId)` → the pairwise subject that client sees (equal to
`identityKeyHelper.profileIdOf`; `subjectUtils` exposes the derivations).

## Signing in

A sign-in names its persona by `login_hint` (id or e-mail), else by the `test-iam-persona` cookie
(`IAM_MOCK_PERSONA_COOKIE`, set on the issuer's host — cookies ignore ports, so one cookie serves every
port). With neither, the interaction screen is an accessible picker: one labelled button per persona
(touch-sized), plus cancel. A browser session is reused as at the real provider; a hint or cookie
naming another persona replaces it. A consent alone (an existing session meeting a new client) is
approved for the session's persona.

`iam.identities(webOrigins?)` answers each persona's sign-in identity — `persona`, `label`, `issuer`,
`loginHint`, `cookie` (on the mock's origin) and `app` are the test kit's `TestIdentity`
(`@owlmeans/viable-common`), so the list is a `VIABLE_TEST_IDENTITIES` file as it is; `email` and
`cookies` (the persona cookie on the issuer's host and on every web origin's host, in the shape a
browser library adds) serve a browser driven directly.

## Clients and claims

`iam.clients.register(id, { redirectUris, entityId, secret?, postLogoutRedirectUris?, config? })` →
`{ clientId, secret }`. It **replaces** the client's redirect URIs with the list given (the secret is
kept when not passed again); `iamService().ensureClient` instead adds to the ones registered.
`entityId` is the owning organization; `config.users` / `config.operators` make the client tenanted
and allow the `organizations` scope. A single-tenant client's subjects act in its owning
organization; a tenanted client's subjects act in their own organizations, home first.

Claims follow the platform: `username` / `preferred_username` from the pairwise subject, `email`
under `email`, `permissions` under `permissions` (unbound sets plus the home organization's, or every
bound set with its `entitySlug` under `organizations`), `organizations` only under `organizations`;
the class defaults (`User`, `Member`, `Owner`) apply as at the provider. Every client may ask for
`openid profile email offline_access permissions organizations`.

`iam.permissions.register(clientId, resource, args?)` declares a permission and answers its name
(`resource` or `resource--action`); `list(clientId)` reads them.

## The runtime IAM API and `iamService()`

The runtime API (`IAM_RUNTIME_ROUTES` plus `/organizations/all`) accepts only the mock's own access
tokens and follows the platform's handlers: members read, owners change, tenancy gates the mutations.
An IAM refusal answers 409 with its own type and message (`IamMockRefusal`), a malformed request 400
(`IamMockPayloadError`).

`iam.iamService(alias?)` is an `IamService` over the same records — what an engine provisions through
(`ensureClient`, `ensurePermission`, `listPermissions`, grants, users, organizations, subjects). What
the mock does not model refuses with `IamUnsupported`, the way a backend without it does: the
`groups` facet (`unsupportedFacet('groups')`), the staff sync (`syncStaff`) and credentials
(`getCredentialsPair`). `revokePermission` touches the named client only: a persona's bare
(every-client) grant is split into one grant per other registered client and what is left for this one.

## State

`iam.save()` → `IamMockState` (JSON-safe, `version` `IAM_MOCK_STATE_VERSION`): the signing and cookie
keys, the directory, every provider record (sessions, grants, tokens, interactions), the events and
the admin permission. `startIamMock({ port, state })` on the same port honours every token, session
and grant the saving instance issued; a state of another version or issuer throws `IamMockError`.
Personas and clients passed beside a state are added over it. `iam.events()` lists what happened
(`picker`, `sign-in`, `refused`, `cancelled`, `token`, `end-session`, `runtime`), oldest first, at most
`IAM_MOCK_EVENT_LIMIT`.

## Opening the mock for a generated project — `iamMockSetupHelper`

| Method | Answers |
|---|---|
| `personasOf(sources, { entity, organizations?, owners?, emailDomain? })` | the personas of the signed-in sources, in order (a source with `signedIn: false` — the guest — gets none); a source without an organization lands in `entity`, a mapped one (`{ probe: 'acme' }`) in its target; `owners` (default `['owner']`) own their organization; e-mail defaults to `<key>@personas.test` |
| `redirectUrisOf(webs, mounts?, callbackPath?)` | the platform's list for one client serving apps under `mounts` on each web origin: the origin and its callback, then every non-empty mount and its callback (default callback `/dispatcher`, `IAM_MOCK_CALLBACK_PATH`); deduplicated |
| `clientConfigOf(tenancy)` | `{ users?: true, operators?: true }` for the flags that are on; `undefined` when none is |
| `tenancyEnvOf(tenancy)` | `{ IAM_TENANCY: 'users,operators' }` for the flags that are on (`IAM_MOCK_TENANCY_ENV`); empty when none is |

A source (`IamMockPersonaSource`: `key`, `label`, `email?`, `name?`, `app?`, `organization?`,
`permissions?`, `signedIn?`) is the test kit's `TestPersona` as it is, so a host passes the kit's
derived personas — one per area kind — straight in.

## Rules

- One mock per port; pass the port the state was saved under.
- Register every redirect URI a test's apps use — a project split into apps needs one per mount
  (`redirectUrisOf`), or the provider refuses the authorization request.
- Never model groups, the staff sync or credentials in a test through the mock: assert the
  `IamUnsupported` refusal, or use a deployed IAM.
- Personas, not people: no real e-mail address or account belongs in a persona list.
