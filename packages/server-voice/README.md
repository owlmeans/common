# @owlmeans/server-voice

The server side of voice input in OwlMeans apps: a voice host that keeps transcription providers in
a context, the provider seam a provider package implements, and the handlers of the
`@owlmeans/common-voice` tree — which admit a request before its body is read, check the recording,
call the active provider and hand what it cost to the application to settle. It names no
transcription service: `@owlmeans/server-voice-openai` is one provider; `makeStaticVoiceProvider`
answers fixed text for tests and local development.

- **Host** — `appendVoiceService(ctx)` / `voiceServiceOf(ctx)`: providers by id, the active one,
  `available()` and `transcribe()`.
- **Provider seam** — `VoiceProvider`: `transcribe(audio, options)`, optional `init`, `verify`,
  `ready` (false while unconfigured: dictation is then reported off).
- **Handlers** — `voiceHandlersOf(tree, hooks)`: `options`, `transcribe` and `serve()`; the hooks
  `enabled`, `admit`, `options`, `settle` carry the application's entitlement and billing.

## Installation

```bash
bun add @owlmeans/server-voice@^0.2.8-rc.0 @owlmeans/common-voice@^0.2.8-rc.0
```

Add a provider package (for example `@owlmeans/server-voice-openai`) or register your own provider.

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
import { appendVoiceService, makeStaticVoiceProvider } from '@owlmeans/server-voice'

const provider = makeStaticVoiceProvider({ text: 'Hello there', seconds: 2 })
appendVoiceService(context).register(provider)
// … provider.calls holds every { audio, options } received
```

## API

| Export | Kind | Description |
|---|---|---|
| `voiceHandlersOf(protocols, hooks?)` | function | `VoiceHandlers` `{ options, transcribe, serve() }` |
| `VoiceHandlerHooks<A, C>` | type | `enabled?`, `admit?`, `options?`, `settle?`, `limits?`, `alias?` — each hook gets the request's context last |
| `appendVoiceService(ctx, alias?)` | function | Ensures and answers the host |
| `voiceServiceOf(ctx, alias?)` | function | The host; `VoiceUnavailableError` when none is registered |
| `createVoiceService(alias?)` | function | A host, not yet registered |
| `VoiceService` | type | `register`, `get`, `list`, `active`, `available(id?)`, `transcribe(audio, options?)` |
| `VoiceProvider`, `VoiceAudio`, `VoiceProviderOptions`, `VoiceProviderResult`, `VoiceTranscribeOptions` | types | The provider seam |
| `VoiceOutcome` | type | What `settle` receives |
| `makeStaticVoiceProvider(options)` | function | `StaticVoiceProvider` — fixed text, records `calls` |
| `VOICE_SERVICE`, `STATIC_VOICE_PROVIDER` | consts | Default alias and id |

## Security and limits

- **Admission first.** `admit` runs before a byte of the body is read; a refused request never
  reaches a provider and its body is drained, not buffered.
- **Bytes over labels.** The declared type must match the recording's container family, and the
  size gives a duration floor a client cannot measure below.
- **Nothing sensitive in logs.** Audio bytes and transcript text never reach a log; the debug line
  holds provider, model, seconds, bytes, type and the text's length.
- **Failures are not settled.** `settle` runs only after a provider answered; an empty transcript is
  settled (the provider was paid) with `empty: true`.

## Related packages

- `@owlmeans/common-voice` — the tree, the shapes and the errors.
- `@owlmeans/server-voice-openai` — the OpenAI provider (connect repository).
- `@owlmeans/client-voice`, `@owlmeans/web-voice` — the calling side.
- `@owlmeans/server-api` (`streamedBody`), `@owlmeans/server-entrypoint` (`bind`).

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
