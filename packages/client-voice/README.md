# @owlmeans/client-voice

The platform-agnostic client of voice input in OwlMeans apps: the calls over the
`@owlmeans/common-voice` tree, the recorder contract a platform implements, a classifier that turns
any failure into what a UI phrases, and the dictation state machine — idle, arming, recording,
transcribing — with a React hook. No DOM: the browser recorder and the button are
`@owlmeans/web-voice`.

- **Calls** — `makeVoiceClient(ctx, protocols)`: `options()` and `transcribe(recording, options)`.
- **Recorder contract** — `VoiceRecorder`: `supported`, `start`, `stop` (answers a
  `VoiceRecording`), `cancel`, `level`, `elapsedMs`.
- **Failures** — `voiceFailureHelper.of(error)`: `VoiceFailureKind` (`denied`, `no-microphone`,
  `busy`, `unsupported`, `too-long`, `empty`, `refused`, `unavailable`, `failed`) plus the status.
- **Dictation** — `createVoiceDictation(options)` and `useVoiceDictation(options)`: auto-stop at
  `maxSeconds`, an `admit` step, an application `transcribe` override, cancel at any stage.

## Installation

```bash
bun add @owlmeans/client-voice@^0.2.8-rc.0 @owlmeans/common-voice@^0.2.8-rc.0
```

`react` is a peer dependency (only `useVoiceDictation` uses it).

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
| `voiceFailureHelper` / `createVoiceFailureHelper()` | helper | `of(error): VoiceFailure` |
| `VoiceFailure`, `VoiceFailureKind` | type, enum | `{ kind, status?, error }` |
| `createVoiceDictation(options)` | function | `VoiceDictation` — the state machine |
| `useVoiceDictation(options)` | hook | `{ state, elapsedMs, level, failure, start, stop, toggle, cancel }` |
| `VoiceDictationOptions`, `VoiceDictationSnapshot`, `VoiceDictationResult` | types | Options and state |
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
- `@owlmeans/api` (`apiStatusHelper`), `@owlmeans/client-entrypoint` (`bindAll`).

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
