---
name: client-voice
description: "How to use @owlmeans/client-voice — the platform-agnostic voice client: makeVoiceClient over a client-bound voice tree (options, transcribe with the recording's base type, measured seconds, language, scope), makeVoiceLiveClient (the live socket: connect, in-band authenticate, start → ready, audio frames, deltas, stop → done, cancel, timeouts), the VoiceRecorder and VoiceStreamer contracts a platform implements, voiceFailureHelper.of (VoiceFailureKind: denied, no-microphone, busy, unsupported, too-long, empty, refused for 402/428, unavailable, failed) and the dictation state machine (createVoiceDictation, useVoiceDictation: idle, arming, recording, transcribing; file or live mode with interim text; admit, auto-stop, transcribe override, cancel). Auto-invoked when wiring dictation or live dictation into a client, classifying a voice failure, or implementing a recorder or streamer for a new platform."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/client-voice

**Layer:** Client
**Install:** `"@owlmeans/client-voice": "^0.2.9-rc.0"` in `dependencies` (peer `react`)

Client half of the voice family: the contract is `@owlmeans/common-voice`, the server
`@owlmeans/server-voice`, the browser recorder and UI `@owlmeans/web-voice` (built on this). No DOM,
no `MediaRecorder`: a platform supplies the `VoiceRecorder` (file mode) and the `VoiceStreamer` (live
mode).

## Key Exports

| Export | What it is |
|---|---|
| `makeVoiceClient(ctx, protocols)` → `VoiceClient` | `options()`, `transcribe(recording, { scope?, language?, signal?, onUploadProgress? })` |
| `VoiceRecording` | `{ blob, type, seconds, bytes }` |
| `VoiceRecorder` | `supported()`, `start({ maxSeconds? })`, `stop()` → recording, `cancel()`, `level()` 0…1, `elapsedMs()`, `recording` |
| `VoiceStreamer` | `supported?()`, `start(onChunk)` (PCM16 LE 24 kHz frames), `stop()` (last partial frame first), `cancel()`, `level()`, `elapsedMs?()` |
| `makeVoiceLiveClient(ctx, protocols, options?)` → `VoiceLiveClient` | `open({ scope?, language?, onDelta })` → `VoiceLiveChannel` |
| `VoiceLiveClientOptions` | `connect?()` (default client-socket `ws` on `protocols.live`, `{ reconnect: false, track: false }` — detached), `authenticate?(connection)`, `readyTimeoutMs?`, `doneTimeoutMs?` |
| `VoiceLiveChannel` | `maxSeconds`, `send(pcm)`, `stop()` → transcript, `cancel()`, `result` (settles on any end) |
| `VOICE_LIVE_READY_TIMEOUT_MS`, `VOICE_LIVE_DONE_TIMEOUT_MS` | 15 000, 30 000 |
| `VOICE_LIVE_CLOSED`, `VOICE_LIVE_TIMEOUT`, `VOICE_LIVE_CANCELLED` | `voice:live:closed`, `voice:live:timeout`, `voice:live:cancelled` — `VoiceLiveError` messages without a frame |
| `voiceFailureHelper` · `createVoiceFailureHelper()` | `of(error)` → `VoiceFailure { kind, status?, error }` |
| `VoiceFailureKind` | `denied`, `no-microphone`, `busy`, `unsupported`, `too-long`, `empty`, `refused`, `unavailable`, `failed` |
| `createVoiceDictation(options)` → `VoiceDictation` | `start`, `stop`, `toggle`, `cancel`, `state()`, `subscribe`, `configure`, `dispose` |
| `useVoiceDictation(options)` | `{ state, elapsedMs, level, failure, interim?, start, stop, toggle, cancel }` |
| `VoiceDictationOptions` | `client`, `recorder`, `mode?` (`VoiceDictationMode`: `file` \| `live`), `liveClient?`, `streamer?`, `maxSeconds?`, `scope?`, `language?`, `admit?`, `transcribe?`, `onText`, `onError?`, `tickMs?` |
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

Live — the same machine, a live client and a platform streamer:

```typescript
const live = makeVoiceLiveClient(context, voiceProtocols, {
  // An application whose socket authenticates in-band (an unguarded socketBase):
  authenticate: async conn => { await conn.auth(AuthenticationStage.Authenticate, { token: context.auth().token }) },
})
const dictation = useVoiceDictation({ client: voice, recorder, mode: 'live', liveClient: live, streamer, onText })
// dictation.interim — the text so far while recording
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
- **Live mode** runs only with `mode: 'live'`, a `liveClient` and a `streamer` whose `supported()` is
  not false — otherwise the same start records a file. `arming` → `admit` → `liveClient.open` (the
  socket, `authenticate`, `start`, `ready`) → `streamer.start(pcm => channel.send(pcm))` →
  `recording` with `interim: ''`, growing with every delta; auto-stop at
  `min(maxSeconds, ready.maxSeconds)`. `stop` → `transcribing` → `streamer.stop()` (its last frame
  still sent) → `channel.stop()` → `done`. A session the service ends by itself while arming or
  recording (its cap, silence, an `error` frame, a closed socket) ends the dictation the same way
  (streamer cancelled, text or failure). A refused microphone cancels the opened channel; a refused
  open never asks for the microphone. `interim` exists only in a live run.
- **The live client** uses one socket per session and closes it after `done`, `error`, `cancel` or a
  timeout. The default socket is DETACHED (`track: false`): client-socket's shared status never sees
  it, so a refused upgrade, a refused authentication or a session's own end never shows as a lost
  main connection (web-panel's `SocketReloadDialog`) — no application wraps a socket of its own. An `error` frame rejects with `VoiceLiveError.fromFailure(frame)` (its `responseStatus`
  classifies it like the HTTP answer); a closed or never-opened socket → `voice:live:closed`; no
  `ready` within `readyTimeoutMs` or no `done` within `doneTimeoutMs` after `stop` →
  `voice:live:timeout`. Audio sent after `stop` is dropped.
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
  cancel aborts the upload. It does not apply to live mode.
- A custom `connect` opens its socket detached too (`socketClientHelper.ws(…, { reconnect: false,
  track: false })`): a tracked socket that never opens stays `'lost'` in the shared status until a
  `retry()`, and web-panel's reload dialog shows for a dictation that merely failed.
- A streamer must release the microphone on `stop` and `cancel`, and `cancel` must be safe while
  `start` is pending — the machine calls it when a run ends during arming.

## Maintaining this package

- **Tests** — `tests/client.spec.ts` (offline, category C: a real `@owlmeans/server-voice` service
  with the static provider over HTTP, a client context calling it), `tests/dictation.spec.ts` (a
  scripted recorder and client through the platform seam): states, auto-stop, empty / short /
  denied, 413 classification, admit false, unsupported, toggle, cancel while arming, the transcribe
  override. `tests/live.spec.ts`: the live client against a real live socket (`tests/live-context.ts`:
  server-voice's live handler, static live provider, in-band authentication) — ready, deltas, done,
  402 refusal classified, missing / wrong authentication, cancel with settlement for audio already
  forwarded, the service's cap, the ready
  timeout, the default socket outside the shared socket status (a session, a closed refusal, a socket
  that never connects — beside a tracked `ws()` that reads `lost`); the live dictation with a scripted streamer and channel — interim, fallback to file,
  auto-stop at the shorter ceiling, service-ended sessions, cancel, refused microphone, refused open.
- **Invariants** — no DOM APIs; failures always end in idle with `failure` set and `onError` called
  once; `onText` never receives an empty string; file-mode snapshots never carry `interim`; the
  machine's own channel cancellation is never reported as an ending.
- **Extending** — a new failure kind goes into `VoiceFailureKind`, the classification tables and
  every `@owlmeans/web-voice` language file.

## Depends On

- `@owlmeans/common-voice`, `@owlmeans/api` (`./status`), `@owlmeans/client-socket` (`socketClientHelper.ws`, detached),
  `@owlmeans/socket`, `@owlmeans/context`, `@owlmeans/entrypoint`

## Related

- [[common-voice]] — the tree and the errors
- [[web-voice]] — the browser recorder and the button over this machine
- [[server-voice]] — what the server checks and answers
- [[client-upload]] — the same client pattern for files
- [[client-socket]] — the socket carrier, its status service and reconnection policy
