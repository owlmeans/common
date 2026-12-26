# OwlMeans Common — Package Dependency Tree

This is the canonical, machine-friendly map of every published `@owlmeans/*` package and its direct dependencies on other `@owlmeans/*` packages. Read it whenever you need to understand the dependency structure of the monorepo: build order, layer boundaries, where to plug a new package, or which package to import from.

**Scope.** All 143 framework packages are included. Provider plugins (chat platforms, reCAPTCHA, Stripe, Mailgun, the Google tag, Google Drive, the npm registry, OSV.dev and deps.dev — the last two not yet published to npm) live in the `connect` monorepo and are not listed; nothing here depends on them. Test-helper packages (`_tpl`, `test`, `test-auth`, `test-integration`, `test-payment`, `test-ui`) are intentionally excluded — they exist to support the testing infrastructure, not to ship to consumers.

**Reading the entries.** Each line `- pkg → dep1, dep2` lists `pkg`'s direct `@owlmeans/*` dependencies (combined `dependencies` + `peerDependencies`, deduplicated, self-references stripped). Non-`@owlmeans/*` deps (React, MUI, Fastify, AJV, axios, etc.) are out of scope here — see each package's own `package.json`.

**The "Quadra" pattern.** Every framework concern is split into up to four layers: **Core** (environment-agnostic) → **Server** (Node/Bun) and **Client** (platform-agnostic React) → **Web** (browser-specific React). React Native lives in a separate [owlmeans/native](https://github.com/owlmeans/native) monorepo and consumes packages from here. The architecture layers below mirror this pattern, with extra layers for shared cross-cutting concerns (auth-common, api-config, infrastructure, domain).

---

## Architecture layers (index)

1. [Configuration & tooling](#1-configuration--tooling) — shared TypeScript configs, scaffolder and skills installer
2. [Core foundations](#2-core-foundations) — environment-agnostic primitives
3. [Cross-cutting domain](#3-cross-cutting-domain) — llm, agent, queue, job, consent, marketing consent, inquiry, mailer, flow, iam, payment, oidc, wled, planning, bot, upload, voice, package verification
4. [Auth shared](#4-auth-shared) — `auth-common`
5. [API & API config](#5-api--api-config) — HTTP client and runtime config plumbing
6. [Storage & infrastructure](#6-storage--infrastructure) — Mongo, Postgres, Redis, S3, file verification and streams, Kubernetes, queue and mail drivers
7. [Server packages](#7-server-packages) — backend (Fastify, Node/Bun)
8. [Client packages (platform-agnostic)](#8-client-packages-platform-agnostic) — React without DOM/Native specifics
9. [Web packages](#9-web-packages) — browser/React DOM
10. [Native packages](#10-native-packages-external-monorepo) — *external monorepo*

---

## 1. Configuration & tooling

Build configuration and the command-line tools that scaffold a project and install agent guidance into it. No framework runtime code — nothing in the layers below imports from here.

- [`dep-config`](packages/dep-config) → *(no `@owlmeans/*` deps)*
- [`agent-skills`](packages/agent-skills) → `llm`, `llm-common`
- [`create-app`](packages/create-app) → `agent-skills`
- [`viable-sdk`](packages/viable-sdk) → `api`, `auth`, `auth-common`, `auth-token`, `basic-ids`, `client-config`, `client-context`, `client-entrypoint`, `client-planning`, `client-upload`, `config`, `context`, `entrypoint`, `error`, `planning`, `route`, `socket`, `upload`, `viable-common`
- [`cli-auth`](packages/cli-auth) → `error`, `oauth`

> **Note.** `cli-auth` is the Node-side half of browser sign-in for a command-line tool: the `~/.owlmeans` dotenv layer, the browser opener, the cross-process sign-in lock and the credential holder that runs the device grant against a server built on `server-oauth`. It has no React, no DOM and no framework runtime, and it builds at L6 — the tooling rule above ("builds after the packages it drives") is about who imports it, not about its level.
>
> **Note.** `viable-sdk` is the connector SDK an external coding agent drives the OwlMeans Platform with, and the closed-source `@owlmeans/viable-mcp` (built outside this repository) is the npx MCP server over it. It sits here for the same reason the two CLIs do: they drive a platform rather than being imported by framework runtime code. `viable-sdk` is Node/Bun, not React and not a browser package — see [Cross-layer notes](#cross-layer-notes).
>
> **Note.** `agent-skills` is the skills installer CLI and `create-app` the scaffolder; `agent-skills` names `llm` and `llm-common` as optional peers for its prompt plugins. Their build position (L3/L4) reflects that tooling dependency, not a framework layer — see [Cross-layer notes](#cross-layer-notes).

## 2. Core foundations

Environment-agnostic primitives. Everything else builds on this layer. Within this layer, the entries are listed in dependency order (lower-level first).

- [`context`](packages/context) → *(no `@owlmeans/*` deps)*
- [`log`](packages/log) → `context`
- [`i18n`](packages/i18n) → *(no `@owlmeans/*` deps)*
- [`basic-ids`](packages/basic-ids) → *(no `@owlmeans/*` deps)*
- [`error`](packages/error) → `i18n`
- [`route`](packages/route) → `context`
- [`router`](packages/router) → `context`
- [`auth`](packages/auth) → `error`
- [`resource`](packages/resource) → `context`, `error`
- [`basic-keys`](packages/basic-keys) → `auth`
- [`entrypoint`](packages/entrypoint) → `auth`, `context`, `route`
- [`state`](packages/state) → `context`, `resource`
- [`socket`](packages/socket) → `auth`, `basic-ids`, `error`, `log`
- [`basic-envelope`](packages/basic-envelope) → `basic-keys`
- [`did`](packages/did) → `auth`, `basic-keys`, `error`, `i18n`, `resource`
- [`config`](packages/config) → `auth`, `context`, `error`, `resource`, `route`

## 3. Cross-cutting domain

Domain-level features that are themselves environment-agnostic but sit on top of multiple core primitives. Server, client, and web layers consume these directly, and each one that needs a backend gets its driver in [Storage & infrastructure](#6-storage--infrastructure) and its transport in the server/client layers.

- [`llm-common`](packages/llm-common) → *(no `@owlmeans/*` deps)*
- [`llm`](packages/llm) → `basic-ids`, `context`, `error`, `llm-common`, `log`
- [`agent-common`](packages/agent-common) → `error`, `flow`, `llm-common`, `resource`
- [`agent`](packages/agent) → `agent-common`, `basic-ids`, `context`, `error`, `flow`, `llm`, `llm-common`, `log`
- [`queue`](packages/queue) → `auth`, `auth-common`, `context`, `entrypoint`, `error`, `resource`, `route`
- [`consent`](packages/consent) → *(no `@owlmeans/*` deps)*
- [`common-inquiry`](packages/common-inquiry) → *(no `@owlmeans/*` deps)*
- [`viable-log`](packages/viable-log) → `log`
- [`mailer`](packages/mailer) → `context`, `error`, `log`
- [`package-inspector`](packages/package-inspector) → `context`, `error`, `log`
- [`flow`](packages/flow) → `auth`, `config`, `error`, `i18n`, `resource`
- [`iam`](packages/iam) → `auth`, `context`, `entrypoint`, `error`, `oidc`, `route`
- [`auth-otp`](packages/auth-otp) → `context`, `error`
- [`bot`](packages/bot) → `context`, `entrypoint`, `error`, `route`
- [`job`](packages/job) → `auth-common`, `entrypoint`, `resource`, `route`
- [`marketing-consent`](packages/marketing-consent) → `context`, `entrypoint`, `error`, `i18n`, `route`
- [`wled`](packages/wled) → `auth`, `entrypoint`, `route`
- [`payment`](packages/payment) → `api-config`, `auth`, `basic-envelope`, `config`, `context`, `entrypoint`, `error`, `i18n`, `resource`, `route`
- [`planning-auth`](packages/planning-auth) → `planning`
- [`planning`](packages/planning) → `auth`, `basic-ids`, `context`, `entrypoint`, `error`, `i18n`, `resource`, `route`
- [`oidc`](packages/oidc) → `auth`, `auth-common`, `basic-envelope`, `config`, `context`, `entrypoint`, `resource`, `route`
- [`viable-common`](packages/viable-common) → `agent-common`, `auth`, `auth-common`, `context`, `entrypoint`, `error`, `flow`, `iam`, `llm-common`, `planning`, `resource`, `route`, `upload`
- [`upload`](packages/upload) → `entrypoint`, `error`, `file-inspector`, `route`
- [`common-voice`](packages/common-voice) → `entrypoint`, `error`, `route`

> **Note.** `agent-common` carries both the agent run-lifecycle records and the runtime-free PIPELINE declaration (`PipelineSpec`/`PipelineRun`); `agent` holds two runtimes over LangGraph — the ReAct loop on the functional API and `makePipeline`, a resumable `StateGraph`. Its storage is PORTS only; the durable Mongo half is `@owlmeans/agent-checkpoint` in the `internal` monorepo, a private package that is not published to npm.
>
> **Note.** `llm-common` declares the `ModelProvider.Delegated` contracts (`DelegatedTask`, `DelegatedResult`, `DelegateTransport`) but holds no runtime for them: the `BaseChatModel` that performs such a call outside the process is `@owlmeans/llm-delegate` in the `internal` monorepo, a private package that is not published to npm. `viable-common` is the runtime-free contract package (slot commands, the connector protocol, the owner console's IAM contract over `iam`, target integrity, the conversion vocabulary) that the OwlMeans Platform, its SDK and its MCP host all read.
>
> **Note.** `log` is the one logging system (levels, scopes, redaction, console override, plugins) — it depends on `context` only, so every layer above may import it; `web-log` is the consent gate its browser analytics plugins build on and `viable-log` a generated app's link to the OwlMeans Platform (two plugins and the stdout/preview contract). `queue` is the abstract job/queue contract — `redis-queue` drives it, `server-job` and `client-job` transport it, and `job` holds the browser-safe application job projections both of them speak. `mailer` is the mail host and transport contract — `mailer-smtp` drives it; provider transports (Mailgun) live in the `connect` monorepo. `consent` holds the provider-agnostic consent policy and the signal-provider host that `web-consent` and `astro` render and connect's `web-gtm` plugs Google Consent Mode into. `marketing-consent` is the marketing opt-in contract that `server-marketing-consent` serves, `marketing-consent-mongo` / `-postgres` store and `web-marketing-consent` renders. `bot` is the runtime-free, browser-safe chat-bot contract (platform descriptors, connections, the text helper a handler matches messages with, the managing and hook protocol trees, the bot errors) that the bot case's server, store, panels and agent tools build on; the platforms themselves are connect's plugins. `common-inquiry` is the runtime-free contract of the customer inquiry widget — its config, window runtime, multipart submission and limits — shared by `web-inquiry`, the widget bundle and a CRM API. `llm-common` carries the serializable LLM/execution contracts that both `llm` (runtime) and `agent-common` (graph contracts) build on.
>
> **Note.** `package-inspector` decides whether a named package is the genuine one or a lookalike, a security placeholder, a copied identity or a risky young package, from the facts of a registry behind its `PackageRegistry` port, and keeps one inspector per registry id in a lazy context host. It names no registry: the npm adapter is connect's `package-registry-npm`.
>
> **Note.** `upload` is the browser-safe contract of the upload family — the policy and its limits counted on the expanded set, sessions and uploaded files with a closed rejection vocabulary, prechecks and the mountable protocol tree. `server-upload` serves it, `client-upload` calls it and `web-upload` renders it. Its one infrastructure edge, `file-inspector` (the `./kinds` subpath only), is deliberate — see [Cross-layer notes](#cross-layer-notes).
>
> **Note.** `common-voice` is the provider-agnostic contract of voice input — the `options` and streamed `transcribe` routes, the `live` socket route with its frames (PCM16 at 24 kHz), the limits, the accepted audio types and the error family. `server-voice` serves it (provider packages such as connect's `server-voice-openai` plug into its host), `client-voice` calls it and runs the dictation state machine, `web-voice` records and renders it. No transcription service, model or price appears in it.

## 4. Auth shared

Sits between core and the server/client auth implementations. References both server-style and client-style entrypoint surfaces.

- [`auth-common`](packages/auth-common) → `auth`, `basic-ids`, `basic-keys`, `client-entrypoint`, `context`, `entrypoint`, `resource`, `route`
- [`auth-token`](packages/auth-token) → `auth`, `context`, `entrypoint`, `resource`, `route`
- [`oauth`](packages/oauth) → `auth`, `entrypoint`, `error`, `flow`, `route`
- [`auth-email`](packages/auth-email) → `auth`, `auth-common`, `context`, `entrypoint`, `error`, `route`

> **Note.** `auth-common` references `client-entrypoint` for typed entrypoint helpers shared by both server and client auth flows. This is a deliberate cross-layer dependency — see [Cross-layer notes](#cross-layer-notes).
>
> **Note.** `auth-email` is the runtime-free contract of e-mail sign-in (PIN, optional password, remembered devices, captcha, developer tech routes): the `makeEmailAuthProtocols` tree, AJV schemas, views, constants and errors that `server-auth-email` serves and `web-auth-email` calls.

## 5. API & API config

HTTP client and the runtime API-config endpoint that lets clients discover backend services.

- [`api`](packages/api) → `auth-common`, `client-config`, `client-route`, `config`, `context`, `entrypoint`, `error`, `i18n`, `log`, `route`
- [`api-config`](packages/api-config) → `config`, `context`, `entrypoint`, `route`
- [`api-config-client`](packages/api-config-client) → `api-config`, `client-context`, `client-entrypoint`, `context`, `log`
- [`api-config-server`](packages/api-config-server) → `api-config`, `server-api`, `server-context`, `server-entrypoint`

## 6. Storage & infrastructure

External-system integrations: Mongo, Postgres, Redis, S3-compatible object storage, Kubernetes, and the concrete drivers behind the abstract `queue` and `mailer` contracts. Most of these depend on `server-context` because they are server-only services.

- [`storage-common`](packages/storage-common) → `auth`, `error`
- [`static-resource`](packages/static-resource) → `context`, `error`, `resource`
- [`file-inspector`](packages/file-inspector) → `error`, `log`, `storage-common`
- [`storage-resource`](packages/storage-resource) → `context`, `error`, `file-inspector`, `log`, `resource`, `server-context`, `storage-common`
- [`image-resource`](packages/image-resource) → `storage-resource`
- [`file-streams`](packages/file-streams) → `context`, `error`, `file-inspector`, `log`, `storage-common`, `storage-resource`
- [`document-text`](packages/document-text) → `error`, `file-inspector`, `file-streams`
- [`mongo-resource`](packages/mongo-resource) → `context`, `log`, `resource`, `server-context`
- [`mongo`](packages/mongo) → `basic-keys`, `context`, `mongo-resource`, `resource`, `server-context`
- [`redis-resource`](packages/redis-resource) → `basic-ids`, `context`, `log`, `resource`, `server-context`
- [`redis`](packages/redis) → `context`, `log`, `redis-resource`, `resource`, `server-context`
- [`redis-queue`](packages/redis-queue) → `basic-ids`, `context`, `error`, `log`, `queue`, `redis`, `redis-resource`, `resource`, `server-context`
- [`postgres-resource`](packages/postgres-resource) → `basic-ids`, `context`, `log`, `resource`, `server-context`
- [`postgres`](packages/postgres) → `basic-keys`, `context`, `log`, `postgres-resource`, `resource`, `server-context`
- [`planning-postgres`](packages/planning-postgres) → `basic-ids`, `context`, `error`, `log`, `planning`, `postgres-resource`, `resource`, `server-planning`
- [`bot-postgres`](packages/bot-postgres) → `context`, `postgres-resource`, `resource`, `server-bot`
- [`marketing-consent-mongo`](packages/marketing-consent-mongo) → `context`, `marketing-consent`, `mongo-resource`, `resource`, `server-marketing-consent`
- [`marketing-consent-postgres`](packages/marketing-consent-postgres) → `context`, `marketing-consent`, `postgres-resource`, `resource`, `server-marketing-consent`
- [`kluster`](packages/kluster) → `config`, `context`, `log`, `server-config`, `server-context`
- [`mailer-smtp`](packages/mailer-smtp) → `context`, `mailer`, `server-context`

> **Note.** `file-inspector` decides what a file really is from its bytes (against its name and media type), detects active PDFs, refuses executables and makes reported names safe. It is server-side (Node/Bun) except for its `./kinds` subpath, the `FileKind` enum alone. `storage-resource` verifies every upload through it before the bytes reach a bucket; `file-streams` re-exports it and every source it builds satisfies its probe port. `storage-common` holds the `FileScope` (organization / project / purpose) that `file-streams`' temporary workspaces and bucket prefixes share.
>
> **Note.** `document-text` turns a document file into Markdown, or the document behind an address read through `file-streams`' pinned fetch (`./fetch`, free of the S3 SDK). It is server-side except for its `./kinds` subpath (formats, failures, extensions). Its readers are pure JavaScript and WebAssembly, so an application installs the same tree on glibc and musl.

## 7. Server packages

Node/Bun backend implementations built on Fastify. Listed in dependency order.

- [`server-route`](packages/server-route) → `context`, `route`
- [`server-config`](packages/server-config) → `config`, `server-route`
- [`server-context`](packages/server-context) → `client-config`, `config`, `context`, `log`, `route`, `server-config`
- [`server-entrypoint`](packages/server-entrypoint) → `context`, `entrypoint`, `route`, `server-route`
- [`server-api`](packages/server-api) → `api`, `auth`, `auth-common`, `context`, `entrypoint`, `error`, `log`, `route`, `server-context`, `server-entrypoint`
- [`server-wl`](packages/server-wl) → `context`, `server-api`, `server-context`, `server-entrypoint`, `wled`
- [`server-oidc-provider`](packages/server-oidc-provider) → `config`, `context`, `entrypoint`, `log`, `oidc`, `route`, `server-api`, `server-context`
- [`server-socket`](packages/server-socket) → `auth`, `basic-envelope`, `context`, `entrypoint`, `error`, `log`, `route`, `server-api`, `server-auth`, `server-context`, `server-entrypoint`, `socket`
- [`captcha`](packages/captcha) → `auth`, `config`, `context`, `log`
- [`server-auth-session`](packages/server-auth-session) → `context`, `redis-resource`, `resource`, `server-context`
- [`server-auth`](packages/server-auth) → `api`, `api-config-server`, `auth`, `auth-common`, `basic-envelope`, `basic-ids`, `basic-keys`, `captcha`, `client-config`, `client-entrypoint`, `config`, `context`, `entrypoint`, `kluster`, `log`, `redis-resource`, `resource`, `route`, `server-api`, `server-auth-identity`, `server-auth-session`, `server-context`, `server-entrypoint`, `server-route`, `server-socket`, `socket`, `static-resource`
- [`server-auth-identity`](packages/server-auth-identity) → `auth`, `auth-common`, `basic-ids`, `context`, `log`, `mongo-resource`, `oidc`, `resource`, `server-context`
- [`server-auth-token`](packages/server-auth-token) → `auth`, `auth-common`, `auth-token`, `context`, `entrypoint`, `log`, `mongo-resource`, `resource`, `server-api`, `server-auth-identity`, `server-context`
- [`server-oauth`](packages/server-oauth) → `auth`, `auth-common`, `auth-token`, `config`, `context`, `entrypoint`, `error`, `mongo-resource`, `oauth`, `resource`, `route`, `server-api`, `server-auth-token`, `server-context`, `static-resource`
- [`server-auth-otp`](packages/server-auth-otp) → `auth`, `auth-otp`, `context`, `error`, `log`, `mailer`, `oidc`, `redis-resource`, `resource`, `server-auth`, `server-auth-identity`, `server-context`
- [`server-auth-email`](packages/server-auth-email) → `auth`, `auth-common`, `auth-email`, `auth-otp`, `basic-envelope`, `basic-keys`, `captcha`, `config`, `context`, `entrypoint`, `log`, `mongo-resource`, `oidc`, `redis-resource`, `resource`, `server-api`, `server-auth`, `server-auth-identity`, `server-auth-otp`, `server-context`, `server-entrypoint`
- [`server-oidc-rp`](packages/server-oidc-rp) → `auth`, `auth-common`, `basic-envelope`, `client-entrypoint`, `config`, `context`, `did`, `entrypoint`, `log`, `oidc`, `resource`, `route`, `server-api`, `server-auth`, `server-auth-session`, `server-context`, `server-entrypoint`
- [`server-iam`](packages/server-iam) → `auth`, `context`, `entrypoint`, `error`, `iam`, `log`, `oidc`, `server-context`, `server-oidc-rp`
- [`server-job`](packages/server-job) → `auth`, `auth-common`, `context`, `entrypoint`, `job`, `log`, `queue`, `resource`, `route`, `server-api`, `server-context`, `server-entrypoint`, `server-socket`, `socket`
- [`server-planning`](packages/server-planning) → `auth`, `auth-common`, `basic-ids`, `context`, `entrypoint`, `error`, `log`, `planning`, `queue`, `resource`, `route`, `server-api`, `server-context`, `server-entrypoint`, `server-socket`, `socket`
- [`server-bot`](packages/server-bot) → `bot`, `context`, `entrypoint`, `error`, `log`, `resource`, `server-api`, `server-entrypoint`
- [`bot-agent`](packages/bot-agent) → `agent`, `bot`, `server-bot`
- [`llm-reader`](packages/llm-reader) → `agent`, `context`, `error`, `llm`, `llm-common`, `log`
- [`llm-reader-playwright`](packages/llm-reader-playwright) → `error`, `llm-reader`, `log`
- [`web-research`](packages/web-research) → `agent`, `agent-common`, `error`, `llm`, `llm-common`, `llm-reader`, `log`, `package-inspector`
- [`server-app`](packages/server-app) → `api`, `client-config`, `client-entrypoint`, `config`, `context`, `entrypoint`, `kluster`, `route`, `server-api`, `server-auth`, `server-context`, `server-entrypoint`, `server-route`, `server-socket`, `static-resource`
- [`server-payment`](packages/server-payment) → `auth`, `config`, `context`, `entrypoint`, `iam`, `log`, `mailer`, `mongo-resource`, `payment`, `resource`, `route`, `server-api`, `server-app`, `server-context`, `server-entrypoint`
- [`server-marketing-consent`](packages/server-marketing-consent) → `auth`, `auth-common`, `context`, `entrypoint`, `error`, `log`, `marketing-consent`, `resource`, `server-api`, `server-auth-token`, `server-context`, `server-entrypoint`
- [`server-upload`](packages/server-upload) → `auth-common`, `context`, `entrypoint`, `file-inspector`, `file-streams`, `log`, `resource`, `server-api`, `server-entrypoint`, `storage-common`, `upload`
- [`server-voice`](packages/server-voice) → `common-voice`, `context`, `entrypoint`, `error`, `log`, `route`, `server-api`, `server-entrypoint`, `server-socket`, `socket`

> **Note.** Several server packages depend on `client-config` / `client-entrypoint` for the shared entrypoint/config types that the server uses to mirror the client surface — see [Cross-layer notes](#cross-layer-notes).
>
> **Note.** `captcha` is server-side despite the missing prefix: the provider-neutral captcha host (`ensureCaptchaService`, `captchaResolverOf`), the `MOD_CAPTCHA` record and lenient policy of `server-auth`'s `captcha` guest plugin, and the strict challenge-less `makeCaptchaCheck`; no provider is built in — Google reCAPTCHA is connect's `captcha-recaptcha`. `server-auth-email` serves e-mail sign-in through private plugins run by `server-auth`'s `makeAuthModel` with an exclusive list, over `server-auth-otp`'s PIN store and `server-auth-identity`'s linking.
>
> **Note.** `server-upload` verifies every received file on the receiving service before it moves: spooled into a `file-streams` workspace scope, checked by `file-inspector`, archives unpacked with `file-streams`' guards; only accepted files reach the application's receiver (a tree, or another service's streamed `file` route). `server-api` carries the streamed request body (`streamedBody`) it reads.
>
> **Note.** `server-voice` is the voice host (recording and live providers by id, the active ones) and the handlers of the `common-voice` tree: the application's `admit` hook runs before the streamed body (`server-api`'s `streamedBody`) is read, then size, container and duration checks, the provider call and the `settle` hook. Its `live` handler is a `server-socket` `connection()` that admits, meters, caps and relays streamed audio to a live provider. It sniffs container head bytes itself instead of depending on `file-inspector`, which classifies WebM/MP4 audio as video and pulls heavy detectors.

## 8. Client packages (platform-agnostic)

React-based, but no DOM or React Native specifics. Web and Native packages consume these. Listed in dependency order.

- [`client-wl`](packages/client-wl) → *(no `@owlmeans/*` deps)*
- [`client-config`](packages/client-config) → `config`
- [`client-context`](packages/client-context) → `api`, `client-config`, `config`, `context`, `i18n`, `log`, `route`
- [`client-route`](packages/client-route) → `client-context`, `route`
- [`client-resource`](packages/client-resource) → `client-context`, `context`, `resource`
- [`client-entrypoint`](packages/client-entrypoint) → `api`, `client-config`, `client-context`, `client-route`, `config`, `context`, `entrypoint`, `error`, `log`, `route`
- [`client-i18n`](packages/client-i18n) → `client`, `client-context`, `i18n`, `log`
- [`client`](packages/client) → `api`, `auth`, `client-context`, `client-entrypoint`, `client-resource`, `config`, `context`, `entrypoint`, `error`, `resource`, `router`, `state`
- [`client-did`](packages/client-did) → `auth`, `client`, `client-context`, `client-resource`, `context`, `did`, `log`, `state`
- [`client-flow`](packages/client-flow) → `auth-common`, `client`, `client-context`, `client-entrypoint`, `client-resource`, `config`, `context`, `entrypoint`, `error`, `flow`, `resource`, `route`
- [`client-socket`](packages/client-socket) → `auth`, `basic-envelope`, `basic-ids`, `client`, `client-context`, `client-entrypoint`, `context`, `entrypoint`, `log`, `socket`
- [`client-payment`](packages/client-payment) → `client-auth`, `context`, `payment`
- [`client-panel`](packages/client-panel) → `auth`, `client`, `client-auth`, `client-entrypoint`, `client-i18n`, `client-route`, `config`, `entrypoint`, `error`, `i18n`, `router`
- [`client-auth`](packages/client-auth) → `api`, `auth`, `auth-common`, `basic-envelope`, `basic-keys`, `client`, `client-context`, `client-entrypoint`, `client-flow`, `client-i18n`, `client-resource`, `client-socket`, `config`, `context`, `did`, `entrypoint`, `error`, `flow`, `i18n`, `log`, `resource`, `socket`, `web-flow`
- [`client-job`](packages/client-job) → `client`, `client-auth`, `client-context`, `client-entrypoint`, `context`, `job`, `log`, `resource`, `socket`, `state`
- [`client-planning`](packages/client-planning) → `auth`, `client-context`, `client-entrypoint`, `context`, `entrypoint`, `error`, `log`, `planning`, `resource`, `route`, `socket`, `state`
- [`client-upload`](packages/client-upload) → `api`, `context`, `entrypoint`, `upload`
- [`client-voice`](packages/client-voice) → `api`, `client-socket`, `common-voice`, `context`, `entrypoint`, `socket`
- [`client-iam`](packages/client-iam) → `client-auth`, `consent`, `context`, `entrypoint`, `iam`, `oidc`, `web-client`, `web-oidc-rp`

> **Note.** Two entries here reach into the web layer, both through plain `dependencies` rather than optional peers. `client-auth` depends on `web-flow` unconditionally, which is why it builds at L10 above `web-flow` at L9. `client-iam` depends on `web-client` and `web-oidc-rp`, so despite the `client-` prefix it is browser-only. See [Cross-layer notes](#cross-layer-notes).

## 9. Web packages

Browser-specific React (DOM, IndexedDB) plus the Astro integration. The panel and OIDC-RP surfaces ship in two UI flavours: `web-panel` / `web-oidc-rp` are the shadcn + Tailwind v4 implementations, `mui-panel` / `mui-oidc-rp` the Material-UI ones kept for existing consumers. Routing defaults to the OwlMeans in-browser plugin (`web-router`); react-router v8 is opt-in via `web-router-react-router`. Listed in dependency order.

- [`web-router`](packages/web-router) → `context`, `router`
- [`web-router-react-router`](packages/web-router-react-router) → `context`, `router`
- [`web-db`](packages/web-db) → `client-context`, `client-resource`, `context`
- [`web-consent`](packages/web-consent) → `consent`
- [`web-log`](packages/web-log) → `consent`, `log`
- [`web-inquiry`](packages/web-inquiry) → `common-inquiry`, `log`
- [`web-captcha`](packages/web-captcha) → *(no `@owlmeans/*` deps)*
- [`web-client`](packages/web-client) → `api`, `auth`, `auth-common`, `client`, `client-auth`, `client-context`, `client-entrypoint`, `client-i18n`, `client-resource`, `client-route`, `config`, `context`, `error`, `i18n`, `log`, `route`, `web-db`, `web-router`
- [`web-flow`](packages/web-flow) → `client`, `client-context`, `client-entrypoint`, `client-flow`, `client-resource`, `context`, `error`, `flow`
- [`web-auth`](packages/web-auth) → `auth`, `auth-common`, `basic-ids`, `basic-keys`, `client`, `client-auth`, `client-flow`, `config`, `context`, `log`, `web-client`
- [`web-auth-token`](packages/web-auth-token) → `auth-token`, `client`, `client-entrypoint`, `client-i18n`, `context`, `entrypoint`, `error`, `i18n`, `web-panel`
- [`web-auth-email`](packages/web-auth-email) → `api`, `auth`, `auth-common`, `auth-email`, `client`, `client-auth`, `client-context`, `client-entrypoint`, `client-flow`, `client-i18n`, `config`, `context`, `entrypoint`, `error`, `i18n`, `log`, `web-captcha`
- [`web-bot`](packages/web-bot) → `bot`, `client`, `client-entrypoint`, `client-i18n`, `entrypoint`, `error`, `i18n`, `log`, `web-panel`
- [`web-oauth`](packages/web-oauth) → `auth-common`, `client`, `client-auth`, `client-context`, `client-entrypoint`, `client-flow`, `client-i18n`, `context`, `entrypoint`, `error`, `flow`, `i18n`, `oauth`, `route`
- [`web-oidc-provider`](packages/web-oidc-provider) → `auth`, `client-flow`, `oidc`, `resource`, `web-client`
- [`web-oidc-rp`](packages/web-oidc-rp) → `auth`, `basic-envelope`, `client`, `client-auth`, `client-flow`, `client-i18n`, `context`, `entrypoint`, `flow`, `log`, `oidc`, `resource`, `web-client`, `web-flow`
- [`web-wl`](packages/web-wl) → `client`, `client-entrypoint`, `context`, `wled`
- [`web-panel`](packages/web-panel) → `api`, `api-config-client`, `auth`, `auth-common`, `basic-envelope`, `client`, `client-auth`, `client-config`, `client-context`, `client-entrypoint`, `client-flow`, `client-i18n`, `client-panel`, `client-route`, `client-socket`, `config`, `context`, `entrypoint`, `error`, `flow`, `i18n`, `log`, `route`, `state`, `web-captcha`, `web-client`, `web-consent`, `web-db`, `web-flow`, `web-router`
- [`web-payment`](packages/web-payment) → `api`, `client-i18n`, `client-payment`, `entrypoint`, `error`, `i18n`, `payment`, `web-panel`
- [`mui-panel`](packages/mui-panel) → `api-config-client`, `auth`, `auth-common`, `basic-envelope`, `client`, `client-auth`, `client-config`, `client-context`, `client-entrypoint`, `client-flow`, `client-i18n`, `client-panel`, `client-route`, `config`, `context`, `entrypoint`, `error`, `flow`, `i18n`, `log`, `route`, `web-captcha`, `web-client`, `web-db`, `web-flow`, `web-router`
- [`mui-oidc-rp`](packages/mui-oidc-rp) → `auth`, `basic-envelope`, `client`, `client-auth`, `client-flow`, `client-i18n`, `context`, `entrypoint`, `flow`, `log`, `oidc`, `resource`, `web-client`, `web-flow`
- [`astro`](packages/astro) → `consent`
- [`web-marketing-consent`](packages/web-marketing-consent) → `auth`, `auth-common`, `client`, `client-auth`, `client-context`, `client-entrypoint`, `client-i18n`, `config`, `context`, `entrypoint`, `i18n`, `marketing-consent`, `route`
- [`web-upload`](packages/web-upload) → `client`, `client-i18n`, `client-upload`, `context`, `i18n`, `log`, `upload`
- [`web-voice`](packages/web-voice) → `client-i18n`, `client-voice`, `common-voice`, `i18n`, `web-panel`

## 10. Native packages (external monorepo)

React Native implementations. **Not in this repo** — see [owlmeans/native](https://github.com/owlmeans/native).

- `@owlmeans/native-client` — RN entry point (analogue of `web-client`)
- `@owlmeans/native-router` — RN router service
- `@owlmeans/native-panel` — RN UI panels (analogue of `web-panel`)
- `@owlmeans/native-db` — RN local storage (analogue of `web-db`)

These consume the platform-agnostic [client packages](#8-client-packages-platform-agnostic) from this repo and never the [web packages](#9-web-packages).

On npm these four packages stop at 0.1.2 (`latest`); the 0.2 line in the `native` monorepo is not published yet.

---

## Cross-layer notes

A handful of dependencies cross the obvious layer boundaries. They are intentional — record them here so they are not "fixed" by mistake:

- **Strongly connected component (SCC) at level 5: `{api, auth-common, client-context, client-entrypoint, client-route}`.** These five packages have mutual `dependencies` references (e.g. `client-context → api → client-route → client-context`). They form a single connected unit and are compiled together. Treat them as one logical layer when reasoning about build order; reaching for one of them generally pulls the others in.
- **Strongly connected component at level 8: `{server-auth, server-socket}`.** `server-auth` declares `server-socket` as a dep, and `server-socket` declares `server-auth` as a dep. Same caveat as the level-5 SCC.
- **`auth-common` → `client-entrypoint`.** `auth-common` exposes typed helpers for the shared auth entrypoints in a form the client uses; the dependency surfaces the client-side helper types in the shared layer. (Part of the level-5 SCC above.)
- **Several server packages → `client-config` / `client-entrypoint`.** `server-context`, `server-app`, `server-auth` and `server-oidc-rp` mirror the client's entrypoint/config types so that route declarations and config payloads stay in sync across the wire. Server packages do not pull in any DOM or React.
- **`client-auth` → `web-flow`.** A regular `dependency`, not an optional peer: the auth dispatcher component imports `SERVICE_PARAM` from `web-flow`, so every consumer of `client-auth` pulls the web flow package in and `client-auth` builds at L10, above `web-flow` at L9. Native applications use a native flow analogue from the [`native` monorepo](https://github.com/owlmeans/native) for the flow itself, but still carry this edge.
- **`client-iam` → `web-client`, `web-oidc-rp`.** `client-iam` wires the IAM login and consent surface onto a browser app, so despite the `client-` prefix it is browser-only and Native applications do not consume it. Anything in it that must reach React Native belongs in `iam` or `client-auth` instead.
- **`viable-sdk` → `api`, `client-context`, `client-entrypoint`, `client-planning`, `auth-token`.** The connector SDK builds an OwlMeans client context so an external process authenticates and calls entrypoints exactly as a browser does — with a long-lived access token instead of a session. It is Node/Bun and pulls in no React or DOM, so despite the `client-*` edges it is not a client-layer package; it is tooling, and the closed-source `@owlmeans/viable-mcp` is the npx CLI over it.
- **OAuth sign-in: `oauth` ← `server-oauth`, `web-oauth`, `cli-auth`.** `oauth` is the shared layer — constants, schemas, the consent protocols, the `oauthFlow` definition and fetch-only client helpers usable in any runtime. `server-oauth` is the authorization server (raw Fastify routes, `server-auth-token` for issuance), `web-oauth` the consent, device-code and done screens, `cli-auth` the command-line credential holder; none of the three depends on another. `web-oauth → client-auth` is the same browser-only edge as `client-iam`: the consent screen signs a person in through the dispatcher and is returned by `client-flow`'s landing.
- **E-mail sign-in: `auth-email` ← `server-auth-email`, `web-auth-email`; captcha: `captcha` (server) / `web-captcha` (browser).** The same contract-and-halves split as OAuth. `web-auth-email → client-auth` is the browser-only edge again (its method plugin, login step and landing); it does NOT depend on `web-panel` — it ships its private shadcn primitives and renders no dialog (a package that renders one depends on `web-panel` for `./dialog`, like `web-auth-token`). `web-captcha` has no `@owlmeans/*` deps on purpose, so an embedded widget bundle can carry it without an ajv-pulling package index. `server-auth → captcha` serves the guest plugin's host, resolver and policy; `web-panel`, `mui-panel → web-captcha` is the neutral captcha renderer; providers live in connect. `test-ui → auth-email, auth-common` (the e-mail tech client and form driver) is a test-helper edge, out of scope here.
- **`web-auth`, `web-oidc-rp`, `client-auth` → `client-flow`.** After sign-in the dispatcher, the supervisor plugin and the Google plugin resume a flow suspended in `client-flow` (`suspendFlow` / `resumeSuspendedFlow`) instead of always navigating home; `web-auth` gained the direct edge, `client-auth` and `web-oidc-rp` already had it.
- **Tooling → domain (`create-app` → `agent-skills` → `llm`, `llm-common`).** The scaffolder and the skills installer are CLIs, not framework layers: they sit in [Configuration & tooling](#1-configuration--tooling) but build after the packages they drive. No runtime framework package depends on either.
- **`astro` → `consent`.** The Astro integration composes the browser consent defaults with a neutral head tag a provider builds (connect's `web-gtm`) for static sites; it is a web-layer package that ships no React.
- **`bot-agent` → `agent`, `server-bot`.** The bridge from a chat bot to an agent: the update as context, the bot's actions as tools. It sits in the server layer, without the `server-` prefix, because its tools call `server-bot`'s `BotActions` (a type-only edge); `agent` is a peer.
- **`llm-reader` → `agent`, `llm`.** Web reading for an LLM: a fetcher with HTTP/SOCKS proxies (it runs a local proxy bridge, so it is Node/Bun only), a page model, and analyses on `llm` models — DOM mode through an `agent` tool loop. It sits in the server layer, without the `server-` prefix. `llm-reader-playwright` is its optional browser renderer, a separate package so `playwright` stays an opt-in peer.
- **`web-research` → `llm-reader`, `agent`, `package-inspector`.** Online-research pipelines (implementation research, an existing product's summary, a design reference, package notes and skills) composed from the reader's clone and crawl, `agent` pipelines and the package verdict engine; models and search are `llm` ports. It sits in the server layer beside `llm-reader`, without the `server-` prefix.
- **`file-streams` → `file-inspector`, `storage-resource` → `file-inspector`.** Byte-level detection lives in its own package so that `storage-resource` — which `file-streams` itself depends on — can verify an upload without depending on `file-streams`. Both edges stay inside the storage layer and point one way: `file-inspector` depends on neither.
- **Uploads: `upload` ← `server-upload`, `client-upload`, `web-upload`; `upload` → `file-inspector`.** The same contract-and-halves split as OAuth. The contract (cross-cutting domain) imports only `@owlmeans/file-inspector/kinds` — the `FileKind` enum with no detectors — so it stays browser-safe while naming the kinds the server detects; this upward edge into the storage layer is deliberate. `server-upload` → `file-streams`, `file-inspector`, `storage-common` is the server-side intake (workspace spool, archive guards, verification). `client-upload` calls the bound protocols through `ctx.entrypoint(…)` (the client context's `api` carries the streamed body and its progress) and imports only `@owlmeans/api/status` to classify a failed file for retry; its `./node` subpath reads local paths. `web-upload` → `client-upload` and ships private shadcn primitives instead of depending on `web-panel`, like `web-auth-email`.
- **Voice: `common-voice` ← `server-voice`, `client-voice`, `web-voice`.** The same contract-and-halves split, provider-agnostic: provider packages (connect's `server-voice-openai`) implement `server-voice`'s `VoiceProvider` and `VoiceLiveProvider` seams and register into its host. `client-voice` imports `@owlmeans/api/status` to classify a failure, like `client-upload`, and `client-socket` for the live socket — which lifts it to L9 beside `server-voice` (→ `server-socket`). Unlike `web-upload`, `web-voice` → `web-panel` is a deliberate edge: `VoiceTextInput` is a web-panel form field (its form context, `TextInput` props and toaster); its button, input and textarea primitives are still private shadcn copies.
- **`web-auth-token`, `web-bot`, `web-payment` → `web-panel`.** The standard dialogs: each imports only the `./dialog` subpath (`Dialog*`, `ConfirmDialog`) and keeps its other shadcn primitives private, so no web package vendors a dialog of its own. `web-panel` depends on none of them; the edge lifts all three to L13.
- **`marketing-consent-mongo`, `marketing-consent-postgres` → `server-marketing-consent`; `planning-postgres` → `server-planning`; `bot-postgres` → `server-bot`.** A store package registers the resources whose aliases and record types its server package declares, so it builds above it although it sits in the storage layer.
- **Test-helper edges (out of scope, recorded so they read as intended).** A test helper may depend on any framework layer except the viable ones: no general test package (`test`, `test-auth`, `test-integration`, `test-payment`, `test-ui`) depends on `viable-common` or any other viable package. The viable test packages live in other repos — `viable-test-kit` in `connect` (public, installed by every generated project), `test-iam` and `viable-browser-session` in `internal` (private, the platform's and the agent's) — and reach this repo's packages from there. Nothing outside the test helpers depends on one.

If you add a new cross-layer dependency, document it here and explain why.

## Build order (topological levels)

Lower levels are compiled before higher ones. `bun run build` orchestrates this via workspace dependency resolution; you usually do not need to think about it. Useful when you suspect a build cycle or are reasoning about partial builds. SCCs (see [Cross-layer notes](#cross-layer-notes)) are listed as a single `{a | b | …}` group.

- **L0** (no `@owlmeans/*` deps): `basic-ids`, `client-wl`, `common-inquiry`, `consent`, `context`, `dep-config`, `i18n`, `llm-common`, `web-captcha`
- **L1**: `astro`, `error`, `log`, `route`, `router`, `web-consent`
- **L2**: `auth`, `auth-otp`, `llm`, `mailer`, `package-inspector`, `resource`, `server-route`, `viable-log`, `web-inquiry`, `web-log`, `web-router`, `web-router-react-router`
- **L3**: `agent-skills`, `basic-keys`, `config`, `entrypoint`, `socket`, `state`, `static-resource`, `storage-common`
- **L4**: `api-config`, `auth-token`, `basic-envelope`, `bot`, `captcha`, `client-config`, `common-voice`, `create-app`, `did`, `file-inspector`, `flow`, `marketing-consent`, `planning`, `server-config`, `server-entrypoint`, `wled`
- **L5**: `agent-common`, `oauth`, `payment`, `planning-auth`, `server-context`, `upload`, `{api | auth-common | client-context | client-entrypoint | client-route}`
- **L6**: `agent`, `api-config-client`, `auth-email`, `cli-auth`, `client-planning`, `client-resource`, `client-upload`, `job`, `kluster`, `mailer-smtp`, `mongo-resource`, `oidc`, `postgres-resource`, `queue`, `redis-resource`, `server-api`, `storage-resource`
- **L7**: `api-config-server`, `client`, `file-streams`, `iam`, `image-resource`, `llm-reader`, `mongo`, `postgres`, `redis`, `server-auth-identity`, `server-auth-session`, `server-bot`, `server-oidc-provider`, `server-wl`, `web-db`
- **L8**: `bot-agent`, `bot-postgres`, `client-did`, `client-flow`, `client-i18n`, `client-socket`, `document-text`, `llm-reader-playwright`, `redis-queue`, `server-auth-token`, `server-upload`, `viable-common`, `web-research`, `web-wl`, `{server-auth | server-socket}`
- **L9**: `client-voice`, `server-app`, `server-auth-otp`, `server-job`, `server-marketing-consent`, `server-oauth`, `server-oidc-rp`, `server-planning`, `server-voice`, `viable-sdk`, `web-flow`, `web-upload`
- **L10**: `client-auth`, `marketing-consent-mongo`, `marketing-consent-postgres`, `planning-postgres`, `server-auth-email`, `server-iam`, `server-payment`
- **L11**: `client-job`, `client-panel`, `client-payment`, `web-auth-email`, `web-client`, `web-marketing-consent`, `web-oauth`
- **L12**: `mui-oidc-rp`, `mui-panel`, `web-auth`, `web-oidc-provider`, `web-oidc-rp`, `web-panel`
- **L13**: `client-iam`, `web-auth-token`, `web-bot`, `web-payment`, `web-voice`


> Levels are computed from `dependencies` + `peerDependencies` over the `@owlmeans/*` namespace, with strongly connected components collapsed. They are advisory — the authoritative build order is whatever Bun resolves at install time.

---

## Visual dependency map

### Architecture layers (top = highest-level, bottom = foundations)

Dependencies flow downward: every package can only import from the layers below it (cross-layer exceptions are documented in [Cross-layer notes](#cross-layer-notes)).

```
 ╔══════════════════════════════════════════════════════════════════════════════╗
 ║  WEB  (browser-specific React / DOM / shadcn / MUI / Astro)      L0–L13      ║
 ║                                                                              ║
 ║  web-panel        web-client      web-flow        web-router                 ║
 ║  web-oidc-rp      web-oidc-provider  web-auth     web-wl        web-db       ║
 ║  mui-panel        mui-oidc-rp     web-payment     web-consent         ║
 ║  astro            web-inquiry     web-bot         web-log       web-oauth    ║
 ║  web-auth-email   web-auth-token  web-upload      web-marketing-consent      ║
 ║  web-router-react-router          web-captcha (no @owlmeans deps)            ║
 ║  web-voice                                                                   ║
 ╠══════════════════════════════════════════════════════════════════════════════╣
 ║  CLIENT  (platform-agnostic React — web + React Native)          L0–L13      ║
 ║                                                                              ║
 ║  client-auth      client-panel    client-flow      client                    ║
 ║  client-socket    client-i18n     client-did       client-payment            ║
 ║  client-job       client-planning client-upload   client-voice               ║
 ║  client-iam ─── browser-only despite the name                                ║
 ║  client-entrypoint ─┐                                                        ║
 ║  client-context     ├─ SCC (mutual refs)                                     ║
 ║  client-route     ──┘                             client-resource            ║
 ║  client-config    client-wl                                                  ║
 ╠══════════════════════════════════════════════════════════════════════════════╣
 ║  SERVER  (Node / Bun / Fastify)                                  L2–L10      ║
 ║                                                                              ║
 ║  server-app       server-auth ─┐                  server-api                 ║
 ║  server-oidc-rp   server-socket┘ SCC              server-oidc-provider       ║
 ║  server-auth-identity  server-auth-otp  server-iam   server-job              ║
 ║  server-entrypoint  server-route  server-context   server-config             ║
 ║  server-wl        server-payment  server-bot       bot-agent                 ║
 ║  server-auth-email  server-auth-session  server-auth-token  server-oauth     ║
 ║  server-planning  server-marketing-consent  server-upload   server-voice     ║
 ║  captcha (server-side, no prefix)                                            ║
 ║  llm-reader       llm-reader-playwright  web-research                        ║
 ╠══════════════════════════════════════════════════════════════════════════════╣
 ║  STORAGE & INFRASTRUCTURE                                        L3–L10      ║
 ║                                                                              ║
 ║  mongo            mongo-resource  redis            redis-resource            ║
 ║  storage-resource image-resource  storage-common   static-resource           ║
 ║  kluster          postgres        postgres-resource                          ║
 ║  redis-queue      mailer-smtp                           ║
 ║  file-inspector   file-streams    bot-postgres     planning-postgres         ║
 ║  marketing-consent-mongo          marketing-consent-postgres                 ║
 ║  document-text                                                               ║
 ╠══════════════════════════════════════════════════════════════════════════════╣
 ║  API & API-CONFIG  (HTTP client + runtime config plumbing)        L4–L7      ║
 ║                                                                              ║
 ║  api              api-config      api-config-client  api-config-server       ║
 ╠══════════════════════════════════════════════════════════════════════════════╣
 ║  AUTH SHARED                                                      L4–L6      ║
 ║                                                                              ║
 ║  auth-common  (bridges core auth ↔ server + client entrypoint surfaces)      ║
 ║  auth-email   (e-mail sign-in contracts: tree, schemas, errors)              ║
 ║  auth-token   (access tokens)    oauth  (OAuth 2.1 contracts)                ║
 ╠══════════════════════════════════════════════════════════════════════════════╣
 ║  CROSS-CUTTING DOMAIN  (environment-agnostic domain logic)        L0–L8      ║
 ║                                                                              ║
 ║  flow             oidc            payment          wled            iam       ║
 ║  queue            consent         mailer           auth-otp   common-inquiry ║
 ║  llm-common       llm             agent-common     agent           bot       ║
 ║  job              marketing-consent  planning      planning-auth   upload    ║
 ║  viable-common    viable-log      package-inspector  common-voice            ║
 ╠══════════════════════════════════════════════════════════════════════════════╣
 ║  CORE FOUNDATIONS  (environment-agnostic primitives)              L0–L4      ║
 ║                                                                              ║
 ║  context          error           auth             config          i18n      ║
 ║  route            router          entrypoint       resource        state     ║
 ║  socket           did             basic-keys       basic-envelope  log       ║
 ║  basic-ids                                                                   ║
 ╠══════════════════════════════════════════════════════════════════════════════╣
 ║  CONFIGURATION & TOOLING                                          L0–L9      ║
 ║                                                                              ║
 ║  dep-config (TypeScript configs)  agent-skills (CLI)  create-app (CLI)       ║
 ║  cli-auth (CLI sign-in)           viable-sdk (connector SDK)                 ║
 ╚══════════════════════════════════════════════════════════════════════════════╝
```

### Build pyramid (L0 compiles first, L13 last)

```
  L13  █████ client-iam  web-auth-token  web-bot  web-payment  web-voice
  L12  ██████ mui-oidc-rp  mui-panel  web-auth  web-oidc-provider  web-oidc-rp
               web-panel
  L11  ███████ client-job  client-panel  client-payment  web-auth-email  web-client
               web-marketing-consent  web-oauth
  L10  ███████ client-auth  marketing-consent-mongo  marketing-consent-postgres
               planning-postgres  server-auth-email  server-iam  server-payment
   L9  ██████████ server-app  server-auth-otp  server-job  server-marketing-consent
               server-oauth  server-oidc-rp  server-planning  viable-sdk  web-flow
               web-upload
   L8  ██████████████ bot-agent  bot-postgres  client-did  client-flow  client-i18n
               client-socket  document-text  llm-reader-playwright  redis-queue  server-auth-token
               server-upload  viable-common  web-research  web-wl
        ██ {server-auth ↔ server-socket}
   L7  ███████████████ api-config-server  client  file-streams  iam  image-resource
               llm-reader  mongo  postgres  redis  server-auth-identity
               server-auth-session  server-bot  server-oidc-provider  server-voice
               server-wl  web-db
   L6  █████████████████ agent  api-config-client  auth-email  cli-auth  client-planning
               client-resource  client-upload  client-voice  job  kluster  mailer-smtp
               mongo-resource  oidc  postgres-resource  queue  redis-resource  server-api
               storage-resource
   L5  ██████ agent-common  oauth  payment  planning-auth  server-context  upload
        █████ {api ↔ auth-common ↔ client-context ↔ client-entrypoint ↔ client-route}
   L4  ███████████████ api-config  auth-token  basic-envelope  bot  captcha
               client-config  common-voice  create-app  did  file-inspector  flow
               marketing-consent  planning  server-config  server-entrypoint  wled
   L3  █████████ agent-skills  basic-keys  config  entrypoint
               socket  state  static-resource  storage-common
   L2  ████████████ auth  auth-otp  llm  mailer  package-inspector  resource
               server-route  viable-log  web-inquiry  web-log  web-router
               web-router-react-router
   L1  ██████ astro  error  log  route  router  web-consent
   L0  █████████ basic-ids  client-wl  common-inquiry  consent  context  dep-config
               i18n  llm-common  web-captcha
        ▲
        └── no @owlmeans/* deps — compile first
```

### Flagship entry-point trees (key paths, simplified)

`server-app` is the typical backend entry point. `web-panel` is the typical frontend entry point. Both pull in much of the framework transitively.

```
server-app
├── server-auth ↔ server-socket  (L8 SCC — mutual ref)
│   ├── server-api
│   │   └── ╌╌ {api | auth-common | client-context | client-entrypoint | client-route}  (L5 SCC)
│   │             └── client-config ← config ← auth ← error ← i18n
│   ├── basic-keys ← auth ← error
│   ├── redis-resource ← server-context ← server-config ← config
│   └── socket ← auth
├── server-api  (see above)
├── server-entrypoint ← entrypoint ← auth
├── server-route  ← route ← context
├── server-context ← server-config ← config
├── kluster ← server-context
└── static-resource ← resource ← context

web-panel
├── web-client  (L11)
│   ├── client-auth  (L10)
│   │   ├── client  (L7)
│   │   │   ├── ╌╌ {client-entrypoint | client-context | ...}  (L5 SCC)
│   │   │   ├── router ← context
│   │   │   └── state ← resource ← context
│   │   ├── client-flow  (L8)
│   │   │   └── flow ← config ← auth ← error ← i18n
│   │   ├── client-socket ← socket ← auth
│   │   └── did ← basic-keys ← auth
│   ├── web-db ← client-resource ← client-context
│   └── web-router ← router ← context
├── web-flow  (L9) ← client-flow ← flow
├── client-panel  (L11) ← client-auth  client-i18n  router
├── client-i18n  (L8) ← i18n
├── web-consent  (L1) ← consent
└── api-config-client  (L6) ← api-config ← config
```

> `←` means "depends on". `↔` means mutual dependency (SCC). `╌╌` marks a node whose subtree is shown elsewhere in the same diagram.

---

## Maintenance

Update this file when:

- A package is added or removed.
- A package's `@owlmeans/*` dependency set changes (added, removed, or moved between `dependencies` / `peerDependencies`).
- A new cross-layer dependency is introduced — also explain why in [Cross-layer notes](#cross-layer-notes).

To regenerate the per-package dep lists, iterate over each `packages/*/package.json` and merge `dependencies` + `peerDependencies` filtered to the `@owlmeans/*` namespace, deduplicated and with self-references stripped. Recompute the SCC list and the topological levels from the same data rather than editing them by hand.
