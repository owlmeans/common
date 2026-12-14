# @owlmeans/test-iam

A loopback IAM for tests: the real `@owlmeans/server-oidc-provider` provider over in-memory records,
with personas instead of people. It serves discovery (with the runtime IAM API's `owlmeans_iam_api`),
authorization, token, JWKS, userinfo, introspection and end-session; one pairwise subject per client;
the permission and organization claims only for the scopes granted; and the runtime IAM API
(`IAM_RUNTIME_ROUTES` plus `/organizations/all`), which accepts only its own access tokens. A sign-in
names its persona by `login_hint` or by the `test-iam-persona` cookie; with neither, an accessible
picker offers one labelled button per persona. Dev dependency only; it listens on `127.0.0.1` only.

## Installation

```bash
bun add -d @owlmeans/test-iam@^0.2.9-rc.0
```

## Usage

```typescript
import { startIamMock } from '@owlmeans/test-iam'

const iam = await startIamMock({
  port: 4180,
  personas: [
    { id: 'owner', label: 'Olivia Owner', email: 'owner@example.test', organization: 'acme', owner: true },
    { id: 'member', label: 'Max Member', email: 'member@example.test', organization: 'acme', groups: ['editors'] },
  ],
  clients: [{ id: 'my-app', entityId: 'acme', redirectUris: ['http://127.0.0.1:3000/callback'] }],
  adminPermission: 'project--admin',
})

iam.issuer                                   // http://127.0.0.1:4180/oidc
iam.permissions.register('my-app', 'order', { permission: 'view', area: 'user' })
iam.personas.subjectOf('member', 'my-app')   // the pairwise subject the app sees
iam.identities(['http://127.0.0.1:3000'])    // per persona: the test kit's TestIdentity (issuer, loginHint, cookie, app) + browser cookies
const engineIam = iam.iamService()           // an IamService over the same records

const state = iam.save()                     // JSON-safe
await iam.stop()
const again = await startIamMock({ port: 4180, state })   // honours every token issued before
```

A host opening the mock for a generated project derives what it needs with `iamMockSetupHelper`:

```typescript
import { iamMockSetupHelper } from '@owlmeans/test-iam'

const personas = iamMockSetupHelper.personasOf(derived, { entity: 'acme', organizations: { probe: 'acme' } })
const redirectUris = iamMockSetupHelper.redirectUrisOf(['http://127.0.0.1:3000'], ['', 'admin'])  // + /dispatcher each
const config = iamMockSetupHelper.clientConfigOf({ users: true })        // { users: true }
const env = iamMockSetupHelper.tenancyEnvOf(config)                      // { IAM_TENANCY: 'users' }
```

## Concepts

- **Personas** — the provider's accounts: `id` (the account, the `login_hint`, the cookie value),
  `label` (the picker button's name), `email`, `organization` (absent: a personal one it owns),
  `owner`, `groups`, further `memberships`, direct `permissions` (a bare name is a blanket grant for
  every client), `disabled` (refused with `access_denied`) and `app` (carried into its identity).
- **Clients** — `entityId` is the organization that owns the client; `config.users` /
  `config.operators` make it tenanted. A single-tenant client's subjects act in its owning
  organization; a tenanted client's subjects act in their own organizations, home first.
- **Claims** — the platform's: `username` / `preferred_username` from the pairwise subject, `email`
  under `email`, `permissions` under `permissions` (unbound sets plus the home organization's,
  unbound, or every bound set with its `entitySlug` under `organizations`), `organizations` only under
  `organizations`. Class defaults (`User`, `Member`, `Owner`) apply as at the provider.
- **Sessions** — a browser session is reused, as at the real provider; a `login_hint` or cookie
  naming another persona replaces it.
- **Admin listing** — `GET <runtime>/organizations/all` needs `adminPermission`: the option, else the
  restored state's, else `IAM_MOCK_ADMIN_PERMISSION` (`project--admin`, the platform's marker).
- **Revokes** — `iamService().revokePermission` touches the named client only: a persona's bare
  (every-client) grant is split into one grant per other registered client and what is left for this one.
- **State** — `save()` carries the keys, the records, every provider artifact (sessions, grants,
  tokens), the events and the admin permission; a restore needs the port it was saved under, since
  tokens name the issuer.
- **Not modelled** — groups and the staff sync (`IamUnsupported`), Keycloak credentials.

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.9-rc.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
