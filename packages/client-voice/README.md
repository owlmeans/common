# @owlmeans/client-voice

The platform-agnostic client of voice input in OwlMeans apps: the calls over the
`@owlmeans/common-voice` tree, the recorder contract a platform implements, a classifier that turns
any failure into what a UI phrases, and the dictation state machine — idle, arming, recording,
transcribing — with a React hook. No DOM: the browser recorder and the button are
`@owlmeans/web-voice`.

- **Calls** — `makeVoiceClient(ctx, protocols)`: `options()` and `transcribe(recording, options)`.
- **Live socket** — `makeVoiceLiveClient(ctx, protocols, options?)`: `open()` a session, `send` PCM
  frames, receive deltas, `stop` for the transcript, `cancel`.
- **Platform contracts** — `VoiceRecorder`: `supported`, `start`, `stop` (answers a
  `VoiceRecording`), `cancel`, `level`, `elapsedMs`; `VoiceStreamer` (live): `start(onChunk)`,
  `stop`, `cancel`, `level`, optional `supported`, `elapsedMs`.
- **Failures** — `voiceFailureHelper.of(error)`: `VoiceFailureKind` (`denied`, `no-microphone`,
  `busy`, `unsupported`, `too-long`, `empty`, `refused`, `unavailable`, `failed`) plus the status.
- **Dictation** — `createVoiceDictation(options)` and `useVoiceDictation(options)`: file or live
  mode, auto-stop at `maxSeconds`, an `admit` step, an application `transcribe` override, the text so
  far (`interim`) in live mode, cancel at any stage.

## Installation

```bash
bun add @owlmeans/client-voice@^0.2.8-rc.0 @owlmeans/common-voice@^0.2.8-rc.0
```

`react` is a peer dependency (only `useVoiceDictation` uses it). Live dictation uses
`@owlmeans/client-socket` (a dependency) — the context needs nothing more than the bound tree.

## Quick start

```typescript
import { bindAll } from '@owlmeans/client-entrypoint'
import { makeVoiceClient } from '@owlmeans/client-voice'
import { voiceProtocols } from './protocols.js'

context.registerEntrypoints(bindAll(voiceProtocols))
const voice = makeVoiceClient(context, voiceProtocols)

const { enabled, maxSeconds } = await voice.options()
const transcript = await voice.transcribe(recording, { scope: projectId, language: 'en' })
```

`transcribe` sends the recording as the raw body under its base type (`audio/webm`) with the
measured seconds, the language and the scope in the query.

## Usage

### Dictation in a component

```tsx
import { useVoiceDictation, VoiceDictationState } from '@owlmeans/client-voice'

const dictation = useVoiceDictation({
  client: voice,
  recorder,                       // a VoiceRecorder (web: makeBrowserVoiceRecorder())
  maxSeconds: 120,
  scope: projectId,
  admit: async () => await ensureBalance(),       // false = end quietly (the app explained why)
  onText: text => insert(text),                   // trimmed, never empty
  onError: failure => explain(failure.kind),      // an empty transcript arrives here as 'empty'
})

<button onClick={dictation.toggle} aria-pressed={dictation.state === VoiceDictationState.Recording}>
  {dictation.state} {Math.floor(dictation.elapsedMs / 1000)}s
</button>
```

| From | Action | To |
|---|---|---|
| `idle` | `start` / `toggle` | `arming` (admit, microphone) → `recording` |
| `recording` | `stop` / `toggle` / `maxSeconds` reached | `transcribing` → `idle` (`onText` or `onError`) |
| `arming`, `recording`, `transcribing` | `cancel` | `idle`, nothing reported, the upload aborted |

A recording smaller than `VOICE_LIMITS.minBytes` ends as `empty` without an upload.
`createVoiceDictation` is the same machine outside React (`subscribe`, `state`, `configure`,
`dispose`).

### Live dictation

```typescript
import { AuthenticationStage } from '@owlmeans/auth'
import { makeVoiceLiveClient } from '@owlmeans/client-voice'

const live = makeVoiceLiveClient(context, voiceProtocols, {
  // A socket under an unguarded base authenticates in-band, before `start`:
  authenticate: async connection => {
    await connection.auth(AuthenticationStage.Authenticate, { token: context.auth().token })
  },
})

const dictation = useVoiceDictation({
  client: voice, recorder, mode: 'live', liveClient: live, streamer,   // web: makeBrowserVoiceStreamer()
  onText: text => insert(text),
})
// dictation.interim — the text recognized so far, while recording
```

Live mode needs a live client and a supported streamer; otherwise the same start records a file.
The session ends at `stop`, at the service's ceiling (`ready.maxSeconds`), after its silence limit
or on a failure — whichever comes first ends the dictation with text or a failure.

Each session opens its own socket through `@owlmeans/client-socket`, without reconnection and
detached from the shared socket status (`{ reconnect: false, track: false }`): a refused, failed or
ended session never reads as the page's lost connection, so no application needs a socket of its
own for it. A custom `connect` should open its socket the same way.

The channel on its own:

```typescript
const channel = await live.open({ scope: projectId, language: 'en', onDelta: piece => show(piece) })
channel.send(pcmFrame)             // mono PCM16 LE at 24 kHz, about 100 ms per frame
const { text, seconds } = await channel.stop()
```

A refusal rejects `open` (or `channel.result`) with a `VoiceLiveError` whose `responseStatus` is the
frame's status — `voiceFailureHelper.of` classifies it exactly like an HTTP answer.

### An application's own sending

`transcribe` replaces `client.transcribe` — for example to retry once after a consent the person
gave in a dialog:

```typescript
useVoiceDictation({ client: voice, recorder, onText, transcribe: async (recording, call) => {
  try {
    return await voice.transcribe(recording, call)
  } catch (error) {
    if (voiceFailureHelper.of(error).status === 428 && await askConsent()) {
      return await voice.transcribe(recording, call)
    }
    throw error
  }
} })
```

## API

| Export | Kind | Description |
|---|---|---|
| `makeVoiceClient(ctx, protocols)` | function | `VoiceClient` `{ options(), transcribe(recording, options?) }` |
| `VoiceTranscribeCallOptions` | type | `scope?`, `language?`, `signal?`, `onUploadProgress?` |
| `VoiceRecorder`, `VoiceRecording`, `VoiceRecorderStartOptions` | types | The platform recorder contract |
| `VoiceStreamer` | type | The platform streamer contract (live) |
| `makeVoiceLiveClient(ctx, protocols, options?)` | function | `VoiceLiveClient` `{ open(options) }` |
| `VoiceLiveClientOptions`, `VoiceLiveChannelOptions`, `VoiceLiveChannel` | types | `connect?`, `authenticate?`, `readyTimeoutMs?`, `doneTimeoutMs?`; `scope?`, `language?`, `onDelta`; `maxSeconds`, `send`, `stop`, `cancel`, `result` |
| `VOICE_LIVE_READY_TIMEOUT_MS`, `VOICE_LIVE_DONE_TIMEOUT_MS`, `VOICE_LIVE_CLOSED`, `VOICE_LIVE_TIMEOUT`, `VOICE_LIVE_CANCELLED` | consts | 15 s, 30 s, and the codes of a session without a failure frame |
| `voiceFailureHelper` / `createVoiceFailureHelper()` | helper | `of(error): VoiceFailure` |
| `VoiceFailure`, `VoiceFailureKind` | type, enum | `{ kind, status?, error }` |
| `createVoiceDictation(options)` | function | `VoiceDictation` — the state machine |
| `useVoiceDictation(options)` | hook | `{ state, elapsedMs, level, failure, interim?, start, stop, toggle, cancel }` |
| `VoiceDictationOptions`, `VoiceDictationSnapshot`, `VoiceDictationResult`, `VoiceDictationMode` | types | Options and state; `file` \| `live` |
| `VoiceDictationState` | enum | `idle`, `arming`, `recording`, `transcribing` |
| `VOICE_DICTATION_TICK_MS`, `VOICE_DEVICE_FAILURES`, `VOICE_STATUS_FAILURES` | consts | The tick and the classification tables |

## Failure classification

| Source | Kind |
|---|---|
| HTTP 400 | `empty` |
| HTTP 402, 428 | `refused` (the application's balance or consent) |
| HTTP 413 | `too-long` |
| HTTP 415 | `unsupported` |
| HTTP 503 | `unavailable` |
| any other status | `failed` |
| `NotAllowedError`, `SecurityError` | `denied` |
| `NotFoundError`, `OverconstrainedError` | `no-microphone` |
| `NotReadableError`, `AbortError` | `busy` |
| `NotSupportedError` | `unsupported` |

## Related packages

- `@owlmeans/common-voice` — the tree, the shapes and the errors.
- `@owlmeans/web-voice` — the browser recorder, the button and the form field.
- `@owlmeans/server-voice` — the serving side.
- `@owlmeans/api` (`apiStatusHelper`), `@owlmeans/client-entrypoint` (`bindAll`), `@owlmeans/client-socket` (the live socket).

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
