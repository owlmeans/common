---
name: client-voice
description: "How to use @owlmeans/client-voice — the platform-agnostic voice client: makeVoiceClient over a client-bound voice tree (options, transcribe with the recording's base type, measured seconds, language, scope), the VoiceRecorder contract a platform implements, voiceFailureHelper.of (VoiceFailureKind: denied, no-microphone, busy, unsupported, too-long, empty, refused for 402/428, unavailable, failed) and the dictation state machine (createVoiceDictation, useVoiceDictation: idle, arming, recording, transcribing; admit, auto-stop, transcribe override, cancel). Auto-invoked when wiring dictation into a client, classifying a voice failure, or implementing a recorder for a new platform."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/client-voice

**Layer:** Client
**Install:** `"@owlmeans/client-voice": "^0.2.8-rc.0"` in `dependencies` (peer `react`)

Client half of the voice family: the contract is `@owlmeans/common-voice`, the server
`@owlmeans/server-voice`, the browser recorder and UI `@owlmeans/web-voice` (built on this). No DOM,
no `MediaRecorder`: a platform supplies the `VoiceRecorder`.

## Key Exports

| Export | What it is |
|---|---|
| `makeVoiceClient(ctx, protocols)` → `VoiceClient` | `options()`, `transcribe(recording, { scope?, language?, signal?, onUploadProgress? })` |
| `VoiceRecording` | `{ blob, type, seconds, bytes }` |
| `VoiceRecorder` | `supported()`, `start({ maxSeconds? })`, `stop()` → recording, `cancel()`, `level()` 0…1, `elapsedMs()`, `recording` |
| `voiceFailureHelper` · `createVoiceFailureHelper()` | `of(error)` → `VoiceFailure { kind, status?, error }` |
| `VoiceFailureKind` | `denied`, `no-microphone`, `busy`, `unsupported`, `too-long`, `empty`, `refused`, `unavailable`, `failed` |
| `createVoiceDictation(options)` → `VoiceDictation` | `start`, `stop`, `toggle`, `cancel`, `state()`, `subscribe`, `configure`, `dispose` |
| `useVoiceDictation(options)` | `{ state, elapsedMs, level, failure, start, stop, toggle, cancel }` |
| `VoiceDictationOptions` | `client`, `recorder`, `maxSeconds?`, `scope?`, `language?`, `admit?`, `transcribe?`, `onText`, `onError?`, `tickMs?` |
| `VoiceDictationState` | `idle`, `arming`, `recording`, `transcribing` |
| `VOICE_DICTATION_TICK_MS`, `VOICE_DEVICE_FAILURES`, `VOICE_STATUS_FAILURES` | 100; DOM error name → kind; status → kind |

## Usage

```typescript
context.registerEntrypoints(bindAll(voiceProtocols))         // before configure/init
const voice = makeVoiceClient(context, voiceProtocols)        // once, outside a render

const dictation = useVoiceDictation({
  client: voice, recorder, scope: projectId,
  admit: async () => await ensureBalance(),                   // false = quiet end
  onText: text => insert(text),
  onError: failure => explain(failure.kind),
})
```

## Behaviour

- **transcribe** sends `body: recording.blob`, `headers['content-type']` = the recording's base type
  (else the transport would send the route's first type and the server's container check would
  refuse), `query.seconds` rounded to 0.01, `language` and `scope` only when given.
- **Dictation**: `start` (idle only) → `arming` → `admit` (false → idle, nothing reported) →
  `recorder.supported()` (false → `unsupported`) → `recorder.start` (a throw is classified) →
  `recording` with a ticker reading `elapsedMs`/`level`; auto-stop at `maxSeconds` (default 300).
  `stop` → `transcribing` → `recorder.stop()`; `bytes < VOICE_LIMITS.minBytes` → `empty` without an
  upload; else `transcribe ?? client.transcribe` with an `AbortController` signal; a trimmed empty
  text → `empty`; else `onText(trimmed, transcript)`.
- **cancel** from any active state: back to idle, the recorder cancelled, the upload aborted, a late
  answer of the cancelled run dropped, nothing reported. `toggle`: idle → start, recording → stop,
  arming → cancel, transcribing → ignored.
- **Failures**: an HTTP status first (400 empty, 402/428 refused, 413 too-long, 415 unsupported,
  503 unavailable, others failed), then a DOM error name, else failed; a `VoiceError` maps by its
  class status.
- `useVoiceDictation` keeps one machine per component, takes the latest options every render
  (`configure`) and disposes on unmount.

## Pitfalls

- `refused` means the application's own gate (balance, consent): let the application explain it
  (`onError` in the UI) instead of a generic message.
- A recorder must release the microphone on `stop` and `cancel` — the browser indicator stays on
  otherwise.
- `transcribe` override receives `(recording, { scope, language, signal })` — pass the signal on so
  cancel aborts the upload.

## Maintaining this package

- **Tests** — `tests/client.spec.ts` (offline, category C: a real `@owlmeans/server-voice` service
  with the static provider over HTTP, a client context calling it), `tests/dictation.spec.ts` (a
  scripted recorder and client through the platform seam): states, auto-stop, empty / short /
  denied, 413 classification, admit false, unsupported, toggle, cancel while arming, the transcribe
  override.
- **Invariants** — no DOM APIs; failures always end in idle with `failure` set and `onError` called
  once; `onText` never receives an empty string.
- **Extending** — a new failure kind goes into `VoiceFailureKind`, the classification tables and
  every `@owlmeans/web-voice` language file.

## Depends On

- `@owlmeans/common-voice`, `@owlmeans/api` (`./status`), `@owlmeans/context`, `@owlmeans/entrypoint`

## Related

- [[common-voice]] — the tree and the errors
- [[web-voice]] — the browser recorder and the button over this machine
- [[server-voice]] — what the server checks and answers
- [[client-upload]] — the same client pattern for files
