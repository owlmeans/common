---
name: server-voice
description: "How to use @owlmeans/server-voice — the server side of voice input: the voice host (appendVoiceService, voiceServiceOf, register / active / available / transcribe), the VoiceProvider seam a provider package implements (transcribe, init, verify, ready), makeStaticVoiceProvider for tests, and voiceHandlersOf(tree, hooks) with the enabled / admit / options / settle hooks — admission before the body is read, size, type and container checks, duration limits with a size floor, billed seconds, provider failures never settled. Auto-invoked when serving dictation, writing a transcription provider, or wiring voice billing and entitlements."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/server-voice

**Layer:** Server
**Install:** `"@owlmeans/server-voice": "^0.2.8-rc.0"` in `dependencies`

Serves the `@owlmeans/common-voice` tree. It owns the order of checks around one transcription and
the provider seam; the application owns who may dictate and who pays (the hooks). It names no
transcription service — `@owlmeans/server-voice-openai` (connect) is one provider.

## Key Exports

| Export | What it is |
|---|---|
| `voiceHandlersOf(protocols, hooks?)` → `VoiceHandlers` | `options`, `transcribe` (bound handlers), `serve()` (base + both, for `registerEntrypoints`) |
| `VoiceHandlerHooks<A, C>` | `enabled?(req, ctx)`, `admit?(req, query, ctx)` → `A`, `options?(req, query, admission, ctx)`, `settle?(req, admission, outcome, ctx)`, `limits?: { maxSeconds?, maxBytes? }`, `alias?` |
| `appendVoiceService(ctx, alias?)` / `voiceServiceOf(ctx, alias?)` / `createVoiceService(alias?)` | ensure the host / read it (`VoiceUnavailableError` when absent) / build one |
| `VoiceService` | `register(provider)`, `get(id)`, `list()`, `active()`, `available(id?)`, `transcribe(audio, options?)` |
| `VoiceProvider` | `id`, `transcribe(audio, options)`, `init?()`, `verify?()`, `ready?()` |
| `VoiceAudio` · `VoiceProviderOptions` · `VoiceProviderResult` · `VoiceTranscribeOptions` | `{ bytes, type, filename, seconds? }`; `{ model?, language?, prompt?, keywords?, signal? }`; `{ text, model, language?, usage }`; + `provider?` |
| `VoiceOutcome` | `{ provider, model, seconds (billed), usage, bytes, type, empty }` |
| `makeStaticVoiceProvider(opts)` → `StaticVoiceProvider` | fixed `text`, optional `seconds` / `model` / `language`; `calls` |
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
`hooks.enabled` (default true).

The host: `register` replaces a provider of the same id and makes it active; `init` of the host runs
every provider's `init`; `available(id?)` = registered and `ready() !== false`.

## Pitfalls

- `VoiceService.ready` is the context lifecycle (`Promise<boolean>`); the provider check is
  `available()`.
- `admit` must throw to refuse — returning is admission. The refusal's own class sets its status.
- Never log `audio.bytes` or `result.text`; the handler's debug line carries `textLength` only.
- The protocol's `maxBytes` is the transport ceiling (Fastify 413); `limits.maxBytes` may only lower it.

## Maintaining this package

- **Tests** — `tests/handlers.spec.ts`, `tests/service.spec.ts` (offline, category C): a real server
  context over HTTP (`tests/context.ts`, `makeVoiceHarness`) with the static provider; covered: hook
  order, billed seconds, 400 / 413 (measure, hook bytes, route, floor) / 415 (noise, mislabelled
  container, video type) / 402 admit refusal without provider call / 503 off / 502 provider failure
  without settle / the host's registration, dispatch and init.
- **Invariants** — admission precedes any body read; a provider failure is never settled; audio and
  text never reach a log; the container sniff (`src/utils/sniff`) covers every `VOICE_AUDIO_TYPES` entry.
- **Extending** — a new provider is a separate package implementing `VoiceProvider`; a new check
  belongs in the handler order above, before the provider call.

## Depends On

- `@owlmeans/common-voice`, `@owlmeans/server-api` (`handlers`, `streamedBody`),
  `@owlmeans/server-entrypoint` (`bind`), `@owlmeans/entrypoint`, `@owlmeans/route`,
  `@owlmeans/context`, `@owlmeans/log`

## Related

- [[common-voice]] — the tree, the shapes, the errors
- [[client-voice]] — the calling side and the failure kinds
- [[server-api]] — streamed bodies, error statuses
- [[server-upload]] — the same admission-before-body pattern for files
