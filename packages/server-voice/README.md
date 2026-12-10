# @owlmeans/server-voice

The server side of voice input in OwlMeans apps: a voice host that keeps transcription providers in
a context, the provider seam a provider package implements, and the handlers of the
`@owlmeans/common-voice` tree — which admit a request before its body is read, check the recording,
call the active provider and hand what it cost to the application to settle — plus the live socket,
which relays streamed audio to a live provider and settles the same way. It names no
transcription service: `@owlmeans/server-voice-openai` is one provider; `makeStaticVoiceProvider`
answers fixed text for tests and local development.

- **Host** — `appendVoiceService(ctx)` / `voiceServiceOf(ctx)`: providers by id, the active one,
  `available()` and `transcribe()`; live providers beside them (`registerLive`, `activeLive`,
  `liveAvailable`).
- **Provider seams** — `VoiceProvider`: `transcribe(audio, options)`, optional `init`, `verify`,
  `ready` (false while unconfigured: dictation is then reported off). `VoiceLiveProvider`:
  `open(options)` → a `VoiceLiveSession` (`append`, `onDelta`, `onFailure?`, `finish`, `cancel`).
- **Live socket** — `voiceLiveHandlerOf(tree, hooks)`: one session per socket, the same hooks, a
  `connect` hook for in-band authentication, metering, the `maxSeconds` cap and an idle finish.
- **Handlers** — `voiceHandlersOf(tree, hooks)`: `options`, `transcribe` and `serve()`; the hooks
  `enabled`, `admit`, `options`, `settle` carry the application's entitlement and billing.

## Installation

```bash
bun add @owlmeans/server-voice@^0.2.8-rc.0 @owlmeans/common-voice@^0.2.8-rc.0
```

Add a provider package (for example `@owlmeans/server-voice-openai`) or register your own provider.
The live socket also needs `@owlmeans/server-socket` in the context (`appendSocketService`,
`createSocketMiddleware()`; `@owlmeans/server-app` wires both) and `ajv`.

## Quick start

```typescript
import { appendVoiceService, voiceHandlersOf } from '@owlmeans/server-voice'
import { appendOpenAiVoiceProvider } from '@owlmeans/server-voice-openai'
import { voiceProtocols } from './protocols.js'

appendVoiceService(context)             // the host (a provider's append creates it too)
appendOpenAiVoiceProvider(context)      // reads cfg.openaiVoice

context.registerEntrypoints(voiceHandlersOf(voiceProtocols, {
  limits: { maxSeconds: 120 },
  admit: async (request, query, ctx) => await balances(ctx).assertVoice(request, query.scope),
  options: async () => ({ model: 'gpt-transcribe', keywords: ['Acme'] }),
  settle: async (request, admission, outcome, ctx) => await ledger(ctx).charge(admission, outcome.seconds),
}).serve())
```

## Usage

### What `transcribe` does, in order

1. Opens the streamed body without reading it.
2. Dictation off (no configured provider, or `enabled` false) → 503 `VoiceUnavailableError`.
3. `admit(request, query, ctx)` — a refusal throws and is answered as it is; the body is drained,
   never buffered, and no provider is called.
4. Reads the body up to the ceiling (the route's `maxBytes`, lowered by `limits.maxBytes`).
5. Fewer than `VOICE_LIMITS.minBytes` → 400 `VoiceEmptyError`.
6. A type outside the route's types, or head bytes of another container family than the type says
   (WebM, Ogg, MP4, MPEG, WAV, FLAC) → 415 `VoiceUnsupportedTypeError`.
7. The measured `seconds`, or the size floor, past `maxSeconds` (+2 s) → 413 `VoiceTooLongError`.
8. `options(request, query, admission, ctx)` → the provider options (the query's language by default).
9. The named provider (`options.provider`) or the active one transcribes; any failure that is not a
   `VoiceError` becomes 502 `VoiceProviderError`, and nothing is settled.
10. `settle(request, admission, outcome, ctx)` receives `VoiceOutcome`: provider, model, billed
    seconds, usage, bytes, type, `empty`.
11. Answers `{ text (trimmed), seconds, language? }`.

Billed seconds are the provider's reported duration when it gives one, else the client's measure
clamped to `[1, maxSeconds]` and never below the size floor.

### Live dictation

```typescript
import { bind } from '@owlmeans/server-entrypoint'
import { appendVoiceService, voiceLiveHandlerOf } from '@owlmeans/server-voice'

appendVoiceService(context).registerLive(liveProvider)   // e.g. appendOpenAiVoiceLiveProvider(context)
context.registerEntrypoints([bind(voiceProtocols.live, voiceLiveHandlerOf(voiceProtocols, {
  ...hooks,                                              // the same enabled / admit / options / settle
  live: async (request, ctx) => await settings(ctx).liveDictation(request),   // an organization switch
  limits: { maxSeconds: 120, idleMs: 15_000 },
  // A socket under an unguarded base authenticates in-band before any other frame is accepted:
  connect: (connection, request, ctx) => { connection.authenticate = myInBandAuth(ctx, connection, request) },
}))])
```

Per socket, one session at a time: `start` → off → 503, `admit` (a refusal is an `error` frame and
the socket stays open), `options`, the provider opens → `ready { maxSeconds }`; each `audio` frame is
forwarded and metered (48 000 bytes a second) until `maxSeconds`, where the session finishes by
itself, as after `idleMs` without audio; `stop` → `settle` → `done { text, seconds }` (the provider's
seconds, else the metered ones rounded up; no audio → empty text, nothing settled); `cancel` or a
closed socket drop the session and settle what the provider received when it is at least a second.
A second `start` is 409, a malformed frame 415, a malformed `start` 400, a provider failure 502 and
never settled. `options` reports `live` only while a live provider is registered.

### Registering a provider

```typescript
import { appendVoiceService } from '@owlmeans/server-voice'
import type { VoiceProvider } from '@owlmeans/server-voice'

const provider: VoiceProvider = {
  id: 'my-asr',
  ready: () => settings().key !== '',
  transcribe: async (audio, options) => {
    // audio.bytes, audio.type ('audio/webm'), audio.filename ('voice.webm'), audio.seconds
    const answer = await callMyService(audio, options)
    return { text: answer.text, model: answer.model, usage: { seconds: answer.duration } }
  },
}
appendVoiceService(context).register(provider)   // the most recent registration is the active one
```

### Tests

```typescript
import { appendVoiceService, makeStaticVoiceLiveProvider, makeStaticVoiceProvider } from '@owlmeans/server-voice'

const provider = makeStaticVoiceProvider({ text: 'Hello there', seconds: 2 })
appendVoiceService(context).register(provider)
// … provider.calls holds every { audio, options } received

const live = makeStaticVoiceLiveProvider({ text: 'Hello there', deltas: ['Hello', ' there'] })
appendVoiceService(context).registerLive(live)
// … live.sessions holds every session: bytes, frames, finished, cancelled; fail: 'open' | 'stream' | 'finish'
```

## API

| Export | Kind | Description |
|---|---|---|
| `voiceHandlersOf(protocols, hooks?)` | function | `VoiceHandlers` `{ options, transcribe, serve() }` |
| `VoiceHandlerHooks<A, C>` | type | `enabled?`, `live?`, `admit?`, `options?`, `settle?`, `limits?`, `alias?` — each hook gets the request's context last |
| `voiceLiveHandlerOf(protocols, hooks?)` | function | The bound handler of `protocols.live` |
| `VoiceLiveHandlerHooks<A, C>`, `VoiceLiveLimits` | types | The file hooks + `connect?`, `limits?: { maxSeconds?, idleMs? }` |
| `appendVoiceService(ctx, alias?)` | function | Ensures and answers the host |
| `voiceServiceOf(ctx, alias?)` | function | The host; `VoiceUnavailableError` when none is registered |
| `createVoiceService(alias?)` | function | A host, not yet registered |
| `VoiceService` | type | `register`, `get`, `list`, `active`, `available(id?)`, `transcribe(audio, options?)`, `registerLive`, `getLive`, `activeLive`, `liveAvailable(id?)` |
| `VoiceProvider`, `VoiceAudio`, `VoiceProviderOptions`, `VoiceProviderResult`, `VoiceTranscribeOptions` | types | The provider seam |
| `VoiceLiveProvider`, `VoiceLiveOpenOptions`, `VoiceLiveSession` | types | The live provider seam |
| `VoiceOutcome` | type | What `settle` receives |
| `makeStaticVoiceProvider(options)` | function | `StaticVoiceProvider` — fixed text, records `calls` |
| `makeStaticVoiceLiveProvider(options)` | function | `StaticVoiceLiveProvider` — fixed text and deltas, records `sessions`, optional failures |
| `VOICE_SERVICE`, `STATIC_VOICE_PROVIDER` | consts | Default alias and id |

## Security and limits

- **Admission first.** `admit` runs before a byte of the body is read; a refused request never
  reaches a provider and its body is drained, not buffered.
- **Bytes over labels.** The declared type must match the recording's container family, and the
  size gives a duration floor a client cannot measure below.
- **Nothing sensitive in logs.** Audio bytes and transcript text never reach a log; the debug line
  holds provider, model, seconds, bytes, type and the text's length.
- **Live audio is metered by the server.** The bytes it forwarded are the billing basis when the
  provider reports no duration, and the cap; audio past `maxSeconds` is never forwarded.
- **Failures are not settled.** `settle` runs only after a provider answered; an empty transcript is
  settled (the provider was paid) with `empty: true`.

## Related packages

- `@owlmeans/common-voice` — the tree, the shapes and the errors.
- `@owlmeans/server-voice-openai` — the OpenAI provider (connect repository).
- `@owlmeans/client-voice`, `@owlmeans/web-voice` — the calling side.
- `@owlmeans/server-api` (`streamedBody`), `@owlmeans/server-socket` (`connection`), `@owlmeans/server-entrypoint` (`bind`).

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.8-rc.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
