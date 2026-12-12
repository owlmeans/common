---
name: server-voice
description: "How to use @owlmeans/server-voice — the server side of voice input: the voice host (appendVoiceService, voiceServiceOf, register / active / available / transcribe, registerLive / getLive / activeLive / liveAvailable), the VoiceProvider and VoiceLiveProvider seams a provider package implements, makeStaticVoiceProvider / makeStaticVoiceLiveProvider for tests, voiceHandlersOf(tree, hooks) with the enabled / live / admit / options / settle hooks — admission before the body is read, size, type and container checks, duration limits with a size floor, billed seconds, provider failures never settled — and voiceLiveHandlerOf(tree, hooks), the live socket (server-socket connection(), connect hook for in-band authentication, one session per socket, metering, the maxSeconds cap, idle finish, cancel settling). Auto-invoked when serving dictation or live dictation, writing a transcription provider, or wiring voice billing and entitlements."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/server-voice

**Layer:** Server
**Install:** `"@owlmeans/server-voice": "^0.2.8-rc.0"` in `dependencies` (peer `ajv`)

Serves the `@owlmeans/common-voice` tree. It owns the order of checks around one transcription and
the provider seam; the application owns who may dictate and who pays (the hooks). It names no
transcription service — `@owlmeans/server-voice-openai` (connect) is one provider.

## Key Exports

| Export | What it is |
|---|---|
| `voiceHandlersOf(protocols, hooks?)` → `VoiceHandlers` | `options`, `transcribe` (bound handlers), `serve()` (base + both, for `registerEntrypoints`) |
| `VoiceHandlerHooks<A, C>` | `enabled?(req, ctx)`, `live?(req, ctx)`, `admit?(req, query, ctx)` → `A`, `options?(req, query, admission, ctx)`, `settle?(req, admission, outcome, ctx)`, `limits?: { maxSeconds?, maxBytes? }`, `alias?` |
| `voiceLiveHandlerOf(protocols, hooks?)` | the bound handler of `protocols.live` (`bind(tree.live, …)` or a `bindTree` member) |
| `VoiceLiveHandlerHooks<A, C>` | the file hooks (one object may serve both) + `connect?(connection, req, ctx)`, `limits?: VoiceLiveLimits` (`maxSeconds?`, `idleMs?`) |
| `appendVoiceService(ctx, alias?)` / `voiceServiceOf(ctx, alias?)` / `createVoiceService(alias?)` | ensure the host / read it (`VoiceUnavailableError` when absent) / build one |
| `VoiceService` | `register(provider)`, `get(id)`, `list()`, `active()`, `available(id?)`, `transcribe(audio, options?)`, `registerLive(provider)`, `getLive(id)`, `activeLive()`, `liveAvailable(id?)` |
| `VoiceProvider` | `id`, `transcribe(audio, options)`, `init?()`, `verify?()`, `ready?()` |
| `VoiceLiveProvider` · `VoiceLiveOpenOptions` | `id`, `open(options)` → `VoiceLiveSession`, `ready?()` · `{ model?, language?, keywords?, signal? }` |
| `VoiceLiveSession` | `model?`, `append(pcm)`, `onDelta(listener)`, `onFailure?(listener)`, `finish()` → `VoiceProviderResult`, `cancel()` |
| `VoiceAudio` · `VoiceProviderOptions` · `VoiceProviderResult` · `VoiceTranscribeOptions` | `{ bytes, type, filename, seconds? }`; `{ model?, language?, prompt?, keywords?, signal? }`; `{ text, model, language?, usage }`; + `provider?` |
| `VoiceOutcome` | `{ provider, model, seconds (billed), usage, bytes, type, empty }` |
| `makeStaticVoiceProvider(opts)` → `StaticVoiceProvider` | fixed `text`, optional `seconds` / `model` / `language`; `calls` |
| `makeStaticVoiceLiveProvider(opts)` → `StaticVoiceLiveProvider` | fixed `text`, `deltas` (one per frame), `seconds?`, `model?`, `fail?: 'open' \| 'stream' \| 'finish'`; `sessions` (`bytes`, `frames`, `finished`, `cancelled`) |
| `VOICE_SERVICE`, `STATIC_VOICE_PROVIDER` | `voice`, `static` |

## Usage

```typescript
import { appendVoiceService, voiceHandlersOf } from '@owlmeans/server-voice'

appendVoiceService(context)
context.registerEntrypoints(voiceHandlersOf(voiceProtocols, {
  limits: { maxSeconds: 120 },
  admit: async (request, query, ctx) => await gate(ctx).admitVoice(request, query.scope),   // throws 402/428
  options: async (_request, query) => ({ model: 'gpt-transcribe', language: query.language }),
  settle: async (_request, admission, outcome, ctx) => await ledger(ctx).charge(admission, outcome),
}).serve())
```

A platform that binds a decorated tree member by member (`bindTree`) takes `options` and
`transcribe` from the result; `serve` is ignored there.

Live — the context also has `appendSocketService` and `createSocketMiddleware()` (server-socket):

```typescript
appendVoiceService(context).registerLive(liveProvider)
const live = voiceLiveHandlerOf(voiceProtocols, {
  ...hooks,                                    // the same enabled / admit / options / settle
  live: async (request, ctx) => await settings(ctx).liveDictation(request),
  limits: { maxSeconds: 120 },
  // Under an unguarded socketBase: authenticate in-band before any frame is accepted.
  connect: (conn, request, ctx) => { conn.authenticate = createWsAuthentication(ctx, conn, request) },
})
context.registerEntrypoints([bind(voiceProtocols.live, live)])
```

## Behaviour

`transcribe`, in order — each step stops the request:

1. `streamedBody(request)` opened, nothing read.
2. Off (no host, no ready provider, or `enabled` false) → 503 `VoiceUnavailableError`.
3. `admit` — a throw is answered as it is; the body is drained, never buffered; no provider call.
4. Body read up to `min(route maxBytes, limits.maxBytes)`; past it → 413 (the rest is read and
   dropped, so the client gets the answer).
5. `< VOICE_LIMITS.minBytes` → 400 `VoiceEmptyError`.
6. Type outside the route's types, or head bytes of another container (EBML/WebM, OggS, ftyp/MP4,
   ID3 or MPEG sync, RIFF…WAVE, fLaC) → 415 `VoiceUnsupportedTypeError`.
7. `query.seconds` or the size floor (`bytes × 8 / 256 000`) above `maxSeconds + 2` → 413.
8. `options` hook (default `{ language: query.language }`) → named provider or the active one
   (none → 503).
9. Provider throws a non-`VoiceError` → 502 `VoiceProviderError(provider id)`, logged at warn without
   text; nothing settled.
10. `settle(outcome)` — billed seconds = `usage.seconds` when finite and positive, else
    `min(maxSeconds, max(1, query.seconds ?? 0, floor))`; an empty transcript is settled with
    `empty: true`.
11. Answer `{ text: trimmed, seconds: billed, language? }`; `finally` drains the body.

`options` answers `{ enabled, maxSeconds, maxBytes, types }`; `enabled` = a ready provider AND
`hooks.enabled` (default true). Only while the host has a live provider it adds `live` = `enabled`
AND a ready live provider AND `hooks.live` (default true).

The live socket (`voiceLiveHandlerOf`), per connection, frames handled one at a time in arrival order:

- Route guards and gates run on the upgrade. `connect` runs first on each socket; under an unguarded
  base the socket model accepts only authentication frames until `request.auth` is set (any other
  frame closes it with 1008).
- `start` → a session already running: `error` 409 `voice:busy:session`; hints failing
  `VoiceLiveStartSchema`: 400 `voice:malformed:start`; off (no ready live provider, `enabled` or
  `live` false): 503; then `admit` (a throw → `error` frame, socket stays open), `options` (its
  `provider` names a live provider), `open` → `ready { maxSeconds }`. An open failure → 502, nothing
  settled.
- `audio` → not canonical base64 of an even byte count: the session is dropped (as `cancel`) and
  `error` 415 `voice:unsupported-type:pcm`; else forwarded and metered up to
  `maxSeconds × 48 000` bytes — at the cap the session finishes by itself, as after `idleMs`
  (default 15 s) without audio. Audio without a session is ignored.
- `stop` (or cap, idle) → `finish()`; billed = `usage.seconds` when finite and positive, else
  `max(1, ceil(bytes / 48 000))`; `settle` then `done { text: trimmed, seconds }`. No audio and no
  usage: `done { text: '', seconds: 0 }`, nothing settled.
- `cancel` or a closed socket → a pending open is aborted (`signal`), the session cancelled; any
  audio forwarded → settled with `max(1, ceil(bytes / 48 000))` seconds (the provider transcribed
  it, and its deltas may have reached the client), `usage: {}`, `empty: true`, under
  `asked model ?? session.model ?? provider id`; no audio → nothing settled.
- A provider failure while audio flows (`onFailure`), in `finish` or in `append` → `error` 502 at
  once, never settled.
- An `error` frame's code: the message of a registered error answering 4xx or of any `VoiceError`,
  else `voice:failed:server` (logged at error); clipped to 256 characters.

`VoiceOutcome.type` is `audio/pcm` for a live session.

The host: `register` replaces a provider of the same id and makes it active; `init` of the host runs
every provider's `init`; `available(id?)` = registered and `ready() !== false`. Live providers are kept
apart with the same rules (`registerLive`, `activeLive`, `liveAvailable`).

## Pitfalls

- `VoiceService.ready` is the context lifecycle (`Promise<boolean>`); the provider check is
  `available()`.
- `admit` must throw to refuse — returning is admission. The refusal's own class sets its status.
- Never log `audio.bytes` or `result.text`; the handler's debug line carries `textLength` only.
- The protocol's `maxBytes` is the transport ceiling (Fastify 413); `limits.maxBytes` may only lower it.
- A live observer that throws closes the socket (server-socket): the handler never throws back —
  every refusal is an `error` frame.
- A guard reading `Authorization` refuses a browser's upgrade; hang `live` under an unguarded
  `socketBase` and install the in-band authentication from `connect`.
- A handler-less `live` member (a `bindTree` without it) is skipped by server-socket — live is off
  until it is bound.

## Maintaining this package

- **Tests** — `tests/handlers.spec.ts`, `tests/service.spec.ts`, `tests/live.spec.ts` (offline,
  category C): a real server context over HTTP (`tests/context.ts`, `makeVoiceHarness`) with the static
  provider; covered: hook order, billed seconds, 400 / 413 (measure, hook bytes, route, floor) / 415
  (noise, mislabelled container, video type) / 402 admit refusal without provider call / 503 off / 502
  provider failure without settle / the host's registration, dispatch and init. Live: a real socket
  server (`tests/live-context.ts`, `makeLiveHarness`: API server + socket service + middleware, a
  query-token guard, an in-band variant) with the static live provider — hook order, refusals as
  frames, reported vs metered seconds, cap, idle, empty stop, cancel and close settling, 409, 415,
  400, provider failures at open / stream / finish, guard refusal, in-band authentication.
- **Invariants** — admission precedes any body read (live: any provider session); a provider failure
  is never settled; audio and text never reach a log; the container sniff (`src/utils/sniff`) covers
  every `VOICE_AUDIO_TYPES` entry; the live relay (`src/utils/relay`) serializes frames through one
  promise chain and never throws at the socket.
- **Extending** — a new provider is a separate package implementing `VoiceProvider`; a new check
  belongs in the handler order above, before the provider call.

## Depends On

- `@owlmeans/common-voice`, `@owlmeans/server-api` (`handlers`, `streamedBody`, `httpErrorHelper`),
  `@owlmeans/server-socket` (`connection`), `@owlmeans/socket`, `@owlmeans/server-entrypoint` (`bind`),
  `@owlmeans/entrypoint`, `@owlmeans/route`, `@owlmeans/context`, `@owlmeans/error`, `@owlmeans/log`;
  `ajv` (peer) for the frame schemas

## Related

- [[common-voice]] — the tree, the shapes, the errors
- [[client-voice]] — the calling side and the failure kinds
- [[server-api]] — streamed bodies, error statuses
- [[server-socket]] — `connection()`, the socket model's authentication stage
- [[server-upload]] — the same admission-before-body pattern for files
