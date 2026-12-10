---
name: common-voice
description: "How to use @owlmeans/common-voice — the provider-agnostic contract of voice input: makeVoiceProtocols (options + a streamed transcribe route), VoiceOptions / VoiceTranscribeQuery (seconds, language, scope) / VoiceTranscript / VoiceUsage with AJV schemas, VOICE_LIMITS, VOICE_AUDIO_TYPES and their extensions, voiceTypeHelper (base type, extension, file name, accepted), and the VoiceError family with HTTP statuses (400 empty, 413 too long, 415 unsupported type, 502 provider, 503 unavailable). Auto-invoked when declaring a voice or dictation endpoint, reading a recorder's media type, or classifying a voice error."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/common-voice

**Layer:** Domain
**Install:** `"@owlmeans/common-voice": "^0.2.8-rc.0"` in `dependencies` (peer `ajv`)

The browser-safe contract of the voice family: one recording in, its text out. The server is
`@owlmeans/server-voice` (providers such as `@owlmeans/server-voice-openai` plug into it), the client
`@owlmeans/client-voice`, the React UI `@owlmeans/web-voice`. Nothing here names a transcription
service, a model or a price: those stay on the server.

## Key Exports

| Export | What it is |
|---|---|
| `makeVoiceProtocols(opts)` → `VoiceProtocols` | `base`, `options` (GET `<path>`), `transcribe` (POST `<path>/transcribe`, raw body via `streamBody`) |
| `VoiceProtocolOptions` | `alias?` (`voice`), `parent?`, `path`, `service?`, `guards?`, `gate?`, `maxBytes?` (413 past it), `types?` (415 for others) |
| `VoiceOptions` | `{ enabled, maxSeconds, maxBytes, types }` |
| `VoiceTranscribeQuery` | `{ seconds?, language?, scope? }` — the client's measure, a BCP 47 hint, opaque attribution |
| `VoiceTranscript` | `{ text, seconds, language? }` |
| `VoiceUsage` | `{ seconds?, inputTokens?, outputTokens?, audioTokens? }` — what a provider reported |
| `VoiceLimits`, `VOICE_LIMITS` | `{ maxBytes: 10 MiB, maxSeconds: 300, minBytes: 256 }` |
| `VOICE_AUDIO_TYPES`, `VOICE_TYPE_EXTENSIONS`, `VOICE_FILE_BASENAME` | webm, ogg, mp4, x-m4a, mpeg, wav (3 spellings), flac → their extensions; `voice` |
| `VOICE_MAX_BITRATE`, `VOICE_SECONDS_TOLERANCE` | 256 000 bit/s (the size floor), 2 s over `maxSeconds` |
| `VOICE_LANGUAGE_MAX_LENGTH`, `VOICE_SCOPE_MAX_LENGTH` | 35, 128 |
| `*Schema` | `VoiceOptionsSchema`, `VoiceTranscribeQuerySchema` (additional properties refused), `VoiceTranscriptSchema`, `VoiceUsageSchema` |
| `voiceTypeHelper` · `createVoiceTypeHelper()` · `VoiceTypeHelper` | `baseOf`, `extensionOf` (`''` unknown), `filenameOf` (`voice.webm`), `isAccepted(type, types?)` |
| `VoiceError` family | `VoiceEmptyError` 400, `VoiceTooLongError` 413, `VoiceUnsupportedTypeError` 415, `VoiceProviderError` 502, `VoiceUnavailableError` 503 |

## Usage

```typescript
import { makeVoiceProtocols } from '@owlmeans/common-voice'

export const voiceProtocols = makeVoiceProtocols({ alias: 'app-voice', parent: apiBase, path: '/voice' })
// voiceProtocols.options    GET  …/voice             → VoiceOptions
// voiceProtocols.transcribe POST …/voice/transcribe  → VoiceTranscript (body: the recording)
```

The same tree is bound server-side with `voiceHandlersOf(tree, hooks).serve()` and client-side with
`bindAll(tree)` + `makeVoiceClient(ctx, tree)`.

## Behaviour

- **Wire values are fixed.** Route aliases `<alias>:options`, `<alias>:transcribe`; error type
  names `VoiceError…`; message prefixes `voice:empty:`, `voice:too-long:`,
  `voice:unsupported-type:`, `voice:provider-failed:`, `voice:unavailable:`.
- **5xx statuses survive.** `VoiceProviderError` and `VoiceUnavailableError` set
  `allowServerErrorStatus`, so the client sees 502 / 503 (the body is an incident id).
- **The query is coerced.** The server's AJV coerces `seconds` from the query string; `language`
  must match `^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$`.
- **Types compare by base.** `audio/webm;codecs=opus` is accepted as `audio/webm`; `video/*` never is.

## Pitfalls

- A tree without a `parent` needs its own `guards` or `gate` — an unguarded transcribe route spends
  money for anyone.
- Two trees in one context need two `alias` values.
- Never add a provider name, model or price to these shapes: the contract stays provider-agnostic.

## Maintaining this package

- **Tests** — `tests/voice.spec.ts` (offline): protocol shape (`streamBodyOf` on `transcribe` only),
  schemas with coercion, `voiceTypeHelper`, error statuses and the marshal round trip.
- **Invariants** — no Node imports; every error class registered with `ResilientError`; the shapes
  stay additive (a client of the previous version keeps working).
- **Extending** — a new accepted type goes into `VOICE_AUDIO_TYPES` + `VOICE_TYPE_EXTENSIONS` and
  into server-voice's container sniff.

## Depends On

- `@owlmeans/entrypoint`, `@owlmeans/route` (`streamBody`), `@owlmeans/error`

## Related

- [[server-voice]] — the voice host, providers and the handlers of this tree
- [[client-voice]] — the calls, the recorder contract and the dictation state machine
- [[web-voice]] — the browser recorder, the button and the field
- [[upload]] — the same streamed-body pattern for files
