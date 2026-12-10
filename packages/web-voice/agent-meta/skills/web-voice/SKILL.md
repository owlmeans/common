---
name: web-voice
description: "How to use @owlmeans/web-voice — voice input for web-panel apps: makeBrowserVoiceRecorder (getUserMedia mono + echo cancellation + noise suppression, MediaRecorder at 32 kbit/s, level meter, measured seconds, tracks stopped), makeBrowserVoiceStreamer (live: AudioWorklet from a Blob URL, resampled to 24 kHz PCM16, 100 ms frames), voicePcmHelper (resampler, pcm16, chunker, levelOf), voiceMimeHelper.pick, voiceTextHelper.merge (caret-aware insertion), the shadcn VoiceButton (file or live mode, data-state, data-mode, aria-pressed, Mic / Square + timer + level ring / spinner, Esc cancels, aria-live status, onInterim, toast on unhandled failures, never natively disabled), VoiceLiveCaption and VoiceTextInput (web-panel form field or textarea with dictation and a live caption), strings in eight languages (WEB_VOICE_RESOURCE, makeVoiceText, useVoiceI18n). Auto-invoked when adding a dictation button, live dictation or a voice-enabled field to a web screen."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/web-voice

**Layer:** Web
**Install:** `"@owlmeans/web-voice": "^0.2.8-rc.0"` in `dependencies`

The browser half of the voice family, built on `@owlmeans/web-panel` and the dictation machine of
`@owlmeans/client-voice`. shadcn/ui primitives (button, input, textarea) are private copies under
`src/@/` — imported relatively, never through a consumer's `@/` alias.

## Key Exports

| Export | What it is |
|---|---|
| `VoiceButton` | `client`, `recorder?` (default: one browser recorder per button), `mode?` (`file` \| `live`), `liveClient?`, `streamer?` (default: one browser streamer per button), `onInterim?(text, active)`, `maxSeconds?`, `scope?`, `language?`, `admit?`, `transcribe?`, `onText`, `onError?` (`true` = handled, else toast), `disabled?`, `size?` (`icon` \| `sm`), `className?`, `data-testid?` (`voice-button`) |
| `VoiceLiveCaption` | `text`, `className?`, `placeholder?` (default `live.listening`), `data-testid?` (`voice-live-caption`) |
| `VoiceTextInput` | web-panel `TextInputProps` + `voice` (button props without `onText`), `multiline?`, `rows?`, `maxLength?` |
| `makeBrowserVoiceRecorder(opts?)` | `VoiceRecorder`; `bitsPerSecond` 32 000, `timesliceMs` 1000, `constraints`, `types` |
| `makeBrowserVoiceStreamer(opts?)` | `VoiceStreamer`; `constraints`, `chunkBytes` (4 800), `batchSamples` (1 024) |
| `voicePcmHelper` · `createVoicePcmHelper()` | `resampler(inputRate, outputRate = 24 000)` → `{ push }`, `pcm16(samples)`, `chunker(size, emit)` → `{ push, flush }`, `levelOf(samples)` |
| `voiceMimeHelper.pick(isTypeSupported?, types?)` | first of `audio/webm;codecs=opus`, `audio/webm`, `audio/ogg;codecs=opus`, `audio/mp4`; `''` none; `null` without `MediaRecorder` |
| `voiceTextHelper.merge(value, text, { start?, end?, maxLength? })` | `{ value, caret, truncated }` |
| `makeVoiceText(lng?)` · `useVoiceI18n()` | `VoiceText { text(key, values?), duration(ms) → m:ss, locale }` |
| `WEB_VOICE_RESOURCE`, `VOICE_RECORDER_TYPES`, `DEFAULT_VOICE_BITS_PER_SECOND`, `DEFAULT_VOICE_TIMESLICE_MS`, `VOICE_LEVEL_FFT_SIZE`, `VOICE_LEVEL_GAIN`, `VOICE_BUTTON_TEST_ID`, `VOICE_LIVE_CAPTION_TEST_ID` | defaults |
| `VOICE_STREAM_BATCH_SAMPLES`, `VOICE_STREAM_FLUSH_MS`, `VOICE_STREAM_WORKLET`, `VOICE_STREAM_WORKLET_SOURCE` | 1 024, 60, `owlmeans-voice-pcm`, the worklet's source |

## Usage

```tsx
const voice = makeVoiceClient(context, voiceProtocols)    // once, outside a render

<VoiceButton client={voice} scope={projectId} data-testid="create-project-voice"
  admit={checkBalance} onError={failure => failure.kind === 'refused' ? (explain(failure), true) : false}
  onText={text => setValue(value => voiceTextHelper.merge(value, text).value)} />

<VoiceTextInput name="description" label multiline voice={{ client: voice, scope: projectId }} />

// Live: the button falls back to file mode where the browser cannot stream or without a live client.
const live = makeVoiceLiveClient(context, voiceProtocols, { authenticate })
<VoiceTextInput name="description" multiline voice={{ client: voice, mode: options.live ? 'live' : 'file', liveClient: live }} />
```

Consumer stylesheet: `@source "<relative>/node_modules/@owlmeans/web-voice/src";`.

## Behaviour

- **Recorder**: `start` asks `getUserMedia({ audio: { channelCount: 1, echoCancellation,
  noiseSuppression, autoGainControl } })`, records the picked type at 32 kbit/s in 1 s chunks (Safari
  drops chunks at ≤100 ms), meters RMS from an `AnalyserNode` (optional — no Web Audio = level 0).
  `stop` joins the chunks into one Blob of the recorder's base type, stops every track and closes the
  audio context; `cancel` discards. Seconds from `performance.now()`.
- **Streamer** (live): the same `getUserMedia` constraints into an `AudioContext` at the device's rate;
  an `AudioWorklet` loaded from a Blob URL (revoked after `addModule`) posts 1 024-sample batches;
  the page resamples them to 24 kHz (window average down, sample hold up), converts to PCM16 LE and
  sends 4 800-byte frames. Level = RMS of the latest batch. `stop` asks the worklet for its partial
  batch (at most 60 ms), flushes the partial frame, stops every track and closes the context.
- **Button**: `data-mode` = the mode that runs (`live` only with `mode: 'live'`, a `liveClient` and a
  supported streamer, else `file`); idle live label `button.startLive`, recording status `status.live`.
  While a live dictation runs `onInterim(text so far, true)`, then `('', false)` when it ends.
  `data-state` = the dictation state; idle = Mic (ghost), arming / transcribing =
  spinner, recording = Square + a ring scaled by the level (destructive). The button never changes
  size between states: `icon` keeps its square and shows `m:ss` as a badge above it, `sm` shows
  `m:ss` inline in place of the label — a box beside it never reflows. `title` and
  `aria-label` follow the state; one `aria-live` line says recording (with the limit), recognizing,
  inserted, cancelled or the failure. Esc (window listener while active) cancels. `disabled` blocks
  starting only; rendered `aria-disabled`.
- **Field**: remembers the selection on select/blur; inserts at it (append when never focused),
  refocuses and places the caret after the text; read-only + `aria-disabled` while the form loader runs.
  In live mode it shows `VoiceLiveCaption` under the box (test id `<voice data-testid>-caption`, else
  `voice-live-caption`) until the final text is inserted; `voice.onInterim` is still called.
- **Caption**: `aria-live` polite with `aria-label` `live.label`, `data-empty`, muted text, at most
  three lines (`max-h-[4.5em]`), scrolled to the newest words; empty it shows `live.listening`.
- **Strings**: `lib:web-voice` (`button.*`, `status.*`, `live.*`, `failure.<VoiceFailureKind>`), registered on
  import for en, pl, ru, be, uk, es, de, fr; read from the registry — no i18n instance needed —
  with regional → base → English fallback; `{max}` filled after lookup.

## Pitfalls

- Never pass `disabled` to a native control here — the boundary test refuses it; use `aria-disabled`.
- Build the client once; the button builds its own recorder once per mount (no device access until
  the first press).
- `onError` returning `true` suppresses the toast — return it only when the application showed its
  own message.
- A new UI string goes into all eight JSON files (the parity test checks keys and placeholders).
- The streamer's worklet is a `blob:` script: a page CSP needs `blob:` in `script-src` (or
  `worker-src`, per browser), else `addModule` fails and the start reports a failure.
- Live mode needs the application's live client; the button never opens a socket by itself.

## Maintaining this package

- **Tests** — `tests/helpers.spec.ts` (mime order and fallbacks, merge spacing / selection /
  maxLength / surrogate pairs), `tests/pcm.spec.ts` (resampling 48 k / 44.1 k without drift / equal /
  up, PCM16 clipping and byte order, level, chunker, 100 ms frames, the streamer unsupported without a
  microphone API), `tests/i18n.spec.ts` (eight-language key and placeholder parity,
  every failure kind, every literal key used, registry read without an instance, durations),
  `tests/package-boundary.spec.ts` (no `@/` imports in src or build, no other panel, no console, no
  native disabled, no provider name).
- **Invariants** — provider-agnostic; private primitives only under `src/@/` with relative imports;
  no theme tokens outside `src/@/globals.css` (dev only); THIRD-PARTY-NOTICES.txt kept.
- **Extending** — a new part goes into `src/components/`; a recorder option into
  `BrowserVoiceRecorderOptions`, a streamer option into `BrowserVoiceStreamerOptions`, and the README.

## Depends On

- `@owlmeans/client-voice`, `@owlmeans/common-voice`, `@owlmeans/web-panel`, `@owlmeans/client-i18n`,
  `@owlmeans/i18n`, `sonner`

## Related

- [[client-voice]] — the state machine and failure kinds this package renders
- [[common-voice]] — the tree and limits
- [[web-panel]] — form context, `TextInput`, the toaster
- [[shadcn-web]] — private primitives, `@source`, notices
- [[web-upload]] — the sibling package with the same shadcn layout
