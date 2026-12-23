---
name: organizations
description: The session's organizations (makeOrganizationScope), an organization the URL names (makeOrganizationResolver), the request-bound runtime IAM client (makeIamRuntimeClient) of a tenanted client's server, and its local-answer seam (appendIamLocalAnswer).
metadata:
  purposes: auth, server-api
  mentions: makeOrganizationScope, organizationOf, organizationsOf, makeOrganizationResolver, OrganizationResolver, makeIamRuntimeClient, IamRuntimeClient, IAM_RUNTIME_ADMIN_ROUTES, organizationEntity, appendIamLocalAnswer, IAM_LOCAL_ANSWER_SERVICE, IamLocalAnswerService
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/server-iam — Organizations and the runtime IAM client

## Organizations of the session

A relying party of a tenanted client has no organization registry of its own: the provider's
`organizations` claim, kept in the session record (`@owlmeans/server-oidc-rp`), is the only source,
re-read on every validation. `makeOrganizationScope(context, request).organizationsOf()` answers all of it and `.organizationOf(slug)` one entry by
slug, as `ResolvedEntity` values keyed by the frozen `entityKey` — use them for a handler that acts in
an organization its URL names rather than the session's acting one (which the guard already attaches
as `req.entity`). A session of a client without the scope acts in none and has none to offer; an
unauthenticated request or a session that is gone is `AuthorizationError` (401).

## An organization the URL names

A handler acting on ANOTHER organization's records (the app owner's admin screens over every
organization) cannot use `organizationOf` — the organization is not in the subject's claims — and must
never key records by the slug (renameable) or an `organizations.all()` item (slugs only).
`makeOrganizationResolver(context, request)` (types `resolver/types.ts`) answers
`resolve(entitySlug) → ResolvedEntity { id: entityKey, slug, iamKey: entityKey }`, the same key as
`req.entity.id` of that organization's own people:

- the context's local-answer seam first, when it holds one (below): its answer, or its refusal, stands;
- one of the subject's own organizations comes from the session's claims, with no network call;
- any other from the runtime route `organizations.entity(entitySlug)` — answered for a member or the
  app owner's unbound marker, `slug` the CURRENT one even when a retired slug was asked;
- answers are cached per resolver (one per request), a failure is not; a refusal is
  `AuthForbidden(ORGANIZATION_REFUSAL)`, an older provider's 404 `IamError('runtime:status:404')`, an
  answer without a key `IamError('runtime:entity:<slug>')` — it NEVER falls back to the slug.

## The runtime IAM client

`makeIamRuntimeClient(context, request)` calls the provider's runtime IAM API (`makeIamRuntimeProtocols` in
`@owlmeans/iam`) as that request's subject:

- **Base** — the provider's discovery field `IAM_API_METADATA` (`owlmeans_iam_api`), read through
  the OIDC client service's adapter `getMetadata()` for the session's client, and cached per context
  and client; a failed lookup is forgotten. A provider that advertises none (Keycloak) is
  `IamClientError('runtime-api:<client>')`.
- **Bearer** — the provider access token of the request's session record, read afresh on every call
  so a token the guard just refreshed is the one sent. A record without one is
  `AuthForbidden('record')`, and nothing is sent.
- **Transport** — plain `fetch` over `IAM_RUNTIME_ROUTES` and `IAM_RUNTIME_ADMIN_ROUTES`: the API is another service's tree, and a
  relying party binds none of it.
- **Refusals** — a marshalled error (development, or a production typed 4xx without its stack) is
  rebuilt into its class. A body that is only an incident id (a fault, an older server) leaves the
  status and the route to decide: a 403 from an owner route is
  `AuthForbidden(ORGANIZATION_OWNER_REFUSAL)`, from an admin route `AuthForbidden(ADMIN_REFUSAL)`, from
  any other route `AuthForbidden(ORGANIZATION_REFUSAL)`; a 401 is `AuthorizationError('iam-runtime')`;
  anything else `IamError('runtime:status:<n>')`. The incident id travels on the error.
- **The owner's listing** — `organizations.all()` (`GET /organizations/all`, `IAM_RUNTIME_ADMIN_ROUTES`)
  answers every organization of the calling app, not only the subject's own (`list()`). The provider
  admits only the app's owner — a subject holding the owner's marker permission, unbound — and only for
  a tenanted client (an untenanted one is its 409). `owner`, `groups` and `home` are the subject's own
  standing in each organization, `owner: false` where it is no member; members are never listed. A
  provider older than the route answers 404 → `IamError('runtime:status:404')`: a caller that must work
  against one treats that as "no listing", never as an empty one.
- **One organization's key** — `organizations.entity(entitySlug)` (`GET /organizations/:entitySlug/entity`,
  `IAM_RUNTIME_ADMIN_ROUTES`) answers `IamRuntimeOrganizationEntity { entitySlug, entityKey, title? }`
  to a member of it or the app's owner (no tenancy requirement); anyone else, and an organization not
  the app's, is a bare 403 → `AuthForbidden(ORGANIZATION_REFUSAL)`. Read it through
  `makeOrganizationResolver`; the key stays on the server. The local-answer seam is asked first.

`members.add` is find-or-create by e-mail and idempotent — that is the provider's job, so a caller
never checks for an existing member first. Owner and member rights are decided by the provider from
the token; nothing sent here can widen them.

## The local-answer seam

An identity the provider does not know — a preview's probe person, admitted by the deployment's own
guard, with no provider session — cannot ask the provider anything: the client would fail at the
session read (`AuthorizationError('record')`). `appendIamLocalAnswer(context, answers)` registers the
optional `IamLocalAnswerService` (alias `IAM_LOCAL_ANSWER_SERVICE`, interface in `types.ts`), and
`organizations.entity(slug)` asks `answers.organizationEntity(request, slug)` before anything else
whenever `context.hasService(IAM_LOCAL_ANSWER_SERVICE)`:

- an `IamRuntimeOrganizationEntity` is the answer — no session read, no call;
- `undefined` means "not this seam's request": the client goes on exactly as without a seam;
- a thrown error surfaces unchanged — throw the provider's own refusal,
  `AuthForbidden(ORGANIZATION_REFUSAL)`, so a caller reads both alike.

`makeOrganizationResolver` asks it before the session's claims (a request it answers has none), then
keys the answer as any other, `runtime:entity:<slug>` on an empty key. ONLY `organizations.entity`
consults it — every other runtime call still needs a provider session. It is asked on every call, so it
decides from the request alone and cheaply; register it before the context initializes, and only where
the identity it answers for is admitted (the template registers it beside its probe, preview only).
