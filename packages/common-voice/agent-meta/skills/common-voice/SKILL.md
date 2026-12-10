---
name: common-voice
description: "How to use @owlmeans/common-voice — the provider-agnostic contract of voice input: makeVoiceProtocols (options, a streamed transcribe route and the live socket route, optionally under a socketBase), VoiceOptions (with live) / VoiceTranscribeQuery (seconds, language, scope) / VoiceTranscript / VoiceUsage with AJV schemas, the live frames (VoiceLiveMessage start/audio/stop/cancel → ready/delta/done/error, VOICE_LIVE_FORMAT PCM16 24 kHz mono) and VoiceLiveError, VOICE_LIMITS, VOICE_AUDIO_TYPES and their extensions, voiceTypeHelper, and the VoiceError family with HTTP statuses (400 empty, 413 too long, 415 unsupported type, 502 provider, 503 unavailable). Auto-invoked when declaring a voice or dictation endpoint, a live dictation socket, reading a recorder's media type, or classifying a voice error."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/common-voice

**Layer:** Domain
**Install:** `"@owlmeans/common-voice": "^0.2.8-rc.0"` in `dependencies` (peer `ajv`)

The browser-safe contract of the voice family: one recording in, its text out — or, live, a PCM stream
in over a socket and the text out while the person speaks. The server is
`@owlmeans/server-voice` (providers such as `@owlmeans/server-voice-openai` plug into it), the client
`@owlmeans/client-voice`, the React UI `@owlmeans/web-voice`. Nothing here names a transcription
service, a model or a price: those stay on the server.

## Key Exports

| Export | What it is |
|---|---|
| `makeVoiceProtocols(opts)` → `VoiceProtocols` | `base`, `options` (GET `<path>`), `transcribe` (POST `<path>/transcribe`, raw body via `streamBody`), `live` (socket `<path>/live`) |
| `VoiceProtocolOptions` | `alias?` (`voice`), `parent?`, `path`, `service?`, `guards?`, `gate?`, `maxBytes?` (413 past it), `types?` (415 for others), `socketBase?` (`live` at `<path>/live` under it instead of under `base`) |
| `VoiceOptions` | `{ enabled, maxSeconds, maxBytes, types, live? }` — `live` present only when the service has a live provider |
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
| `VoiceLiveMessage` | frame events: client `start`, `audio`, `stop`, `cancel`; server `ready`, `delta`, `done`, `error` |
| `VoiceLiveStart` · `VoiceLiveAudio` · `VoiceLiveStop` · `VoiceLiveCancel` | `{ language?, scope? }` · `{ audio }` (base64 PCM) · `{}` · `{}` |
| `VoiceLiveReady` · `VoiceLiveDelta` · `VoiceLiveDone` · `VoiceLiveFailure` | `{ maxSeconds }` · `{ text }` (a piece; the client joins them) · `{ text, seconds }` · `{ status, code }` |
| `VoiceLive*Schema` | one AJV schema per frame; `VoiceLiveAudioSchema` = canonical base64 up to `VOICE_LIVE_MAX_FRAME_BYTES` |
| `VOICE_LIVE_FORMAT`, `VOICE_LIVE_BYTES_PER_SECOND` | `{ type: 'audio/pcm', rate: 24 000, channels: 1, bits: 16 }`, 48 000 (the metering unit) |
| `VOICE_LIVE_CHUNK_MS`, `VOICE_LIVE_MAX_FRAME_BYTES`, `VOICE_LIVE_IDLE_MS`, `VOICE_LIVE_CODE_MAX_LENGTH`, `VOICE_LIVE_PATH` | 100, 48 000 (1 s), 15 000, 256, `/live` |
| `VoiceLiveError` | a failure frame as an error: message = the frame's `code`, `responseStatus` = its `status` (`VoiceLiveError.fromFailure(frame)`); default message `voice:live:failed` |

## Usage

```typescript
import { makeVoiceProtocols } from '@owlmeans/common-voice'

export const voiceProtocols = makeVoiceProtocols({ alias: 'app-voice', parent: apiBase, path: '/voice' })
// voiceProtocols.options    GET  …/voice             → VoiceOptions
// voiceProtocols.transcribe POST …/voice/transcribe  → VoiceTranscript (body: the recording)
```

The same tree is bound server-side with `voiceHandlersOf(tree, hooks).serve()` (+
`bind(tree.live, voiceLiveHandlerOf(tree, hooks))` for live) and client-side with `bindAll(tree)` +
`makeVoiceClient(ctx, tree)` / `makeVoiceLiveClient(ctx, tree, …)`.

A browser cannot send `Authorization` on a WebSocket upgrade, so an application whose guard reads
that header hangs `live` under an unguarded socket base and authenticates in-band:

```typescript
makeVoiceProtocols({ alias: 'app-voice', path: '/voice', guards: AUTH_GUARD, socketBase: updateBase })
// live → <updateBase>/voice/live, inheriting updateBase's (absent) guards; options/transcribe keep AUTH_GUARD
```

## Behaviour

- **Wire values are fixed.** Route aliases `<alias>:options`, `<alias>:transcribe`, `<alias>:live`;
  live frame events (`VoiceLiveMessage`); error type names `VoiceError…`; message prefixes `voice:empty:`, `voice:too-long:`,
  `voice:unsupported-type:`, `voice:provider-failed:`, `voice:unavailable:`.
- **5xx statuses survive.** `VoiceProviderError` and `VoiceUnavailableError` set
  `allowServerErrorStatus`, so the client sees 502 / 503 (the body is an incident id).
- **The query is coerced.** The server's AJV coerces `seconds` from the query string; `language`
  must match `^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$`.
- **Types compare by base.** `audio/webm;codecs=opus` is accepted as `audio/webm`; `video/*` never is.
- **Live audio is one format.** Mono PCM16 little-endian at 24 kHz, base64 in `audio` frames of an
  even byte count (about 100 ms each, at most 1 s); a session is billed on the provider's seconds,
  else `bytes / VOICE_LIVE_BYTES_PER_SECOND` rounded up.
- **A live failure reads like an HTTP answer.** A `VoiceLiveFailure` carries the status the
  transcribe route would answer and the code (a typed refusal's message, e.g. an application's
  `out-of-tokens:…`); `VoiceLiveError.responseStatus` makes `@owlmeans/api/status` read it.

## Pitfalls

- A tree without a `parent` needs its own `guards` or `gate` — an unguarded transcribe route spends
  money for anyone.
- Two trees in one context need two `alias` values.
- `live` under the voice base inherits its guards: a header guard there refuses browsers. Use
  `socketBase` and an in-band authentication (see server-voice's `connect` hook).
- Never add a provider name, model or price to these shapes: the contract stays provider-agnostic.

## Maintaining this package

- **Tests** — `tests/voice.spec.ts` (offline): protocol shape (`streamBodyOf` on `transcribe` only,
  `live` as a socket route under the base or the `socketBase`), schemas with coercion, the live frame
  schemas, `voiceTypeHelper`, error statuses, `VoiceLiveError.fromFailure` and the marshal round trip.
- **Invariants** — no Node imports; every error class registered with `ResilientError`; the shapes
  stay additive (a client of the previous version keeps working).
- **Extending** — a new accepted type goes into `VOICE_AUDIO_TYPES` + `VOICE_TYPE_EXTENSIONS` and
  into server-voice's container sniff.

## Depends On

- `@owlmeans/entrypoint`, `@owlmeans/route` (`streamBody`, `socket`), `@owlmeans/error`

## Related

- [[server-voice]] — the voice host, providers and the handlers of this tree
- [[client-voice]] — the calls, the recorder contract and the dictation state machine
- [[web-voice]] — the browser recorder, the button and the field
- [[upload]] — the same streamed-body pattern for files
