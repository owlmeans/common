# @owlmeans/web-voice

Voice input for OwlMeans web applications built on `@owlmeans/web-panel`: the browser microphone, a
dictation button and a form field with dictation, styled with shadcn/ui on Tailwind v4 and localized
in eight languages (en, pl, ru, be, uk, es, de, fr). It drives the state machine of
`@owlmeans/client-voice` and calls the `@owlmeans/common-voice` tree.

- **Recorder** — `makeBrowserVoiceRecorder()`: `getUserMedia` (mono, echo cancellation, noise
  suppression, auto gain) into a `MediaRecorder` at 32 kbit/s, a level meter, the measured duration;
  every track stops when a recording ends.
- **Streamer** (live) — `makeBrowserVoiceStreamer()`: the same microphone through an `AudioWorklet`,
  resampled to 24 kHz PCM16 and sent in 100 ms frames (`voicePcmHelper` does the arithmetic).
- **Button** — `VoiceButton`: microphone, then a stop square with the elapsed time and a ring that
  follows the voice level, then a spinner; Esc cancels; an `aria-live` line announces each step. In
  live mode the text recognized so far goes to `onInterim`.
- **Caption** — `VoiceLiveCaption`: the live text, muted, in a strip over the bottom edge of its box
  (at most two lines, the newest words in view); the box keeps its size and pads for it, so the
  layout never shifts.
- **Field** — `VoiceTextInput`: web-panel's `TextInput` (or a textarea) with the button; the text
  goes in at the caret or replaces the selection; in live mode the caption overlays the box's bottom
  edge (a one-line input: it floats under the input).
- **Helpers** — `voiceMimeHelper.pick()` (the recorder type), `voiceTextHelper.merge()` (the text
  into a value), `makeVoiceText()` / `useVoiceI18n()` (the strings).

## Installation

```bash
bun add @owlmeans/web-voice@^0.2.8-rc.0 @owlmeans/client-voice@^0.2.8-rc.0 @owlmeans/common-voice@^0.2.8-rc.0
```

Peers: `react`, `react-dom`, `react-hook-form`, `lucide-react`, `clsx`, `tailwind-merge`,
`class-variance-authority`, `tailwindcss` (v4) — what a web-panel application already has. Failures
are shown with `sonner`'s `toast`, so the web-panel `Toaster` displays them.

Let Tailwind see the package's classes — one line in the application's stylesheet (adjust the
relative depth to your layout):

```css
@source "../../../node_modules/@owlmeans/web-voice/src";
```

## Quick start

```tsx
import { makeVoiceClient } from '@owlmeans/client-voice'
import { VoiceButton } from '@owlmeans/web-voice'

const voice = makeVoiceClient(context, voiceProtocols)

<VoiceButton client={voice} scope={projectId} onText={text => setPrompt(prompt => `${prompt} ${text}`)} />
```

The button renders `data-state` (`idle`, `arming`, `recording`, `transcribing`), `data-mode`
(`file`, `live`), `aria-pressed` and `data-testid="voice-button"` unless you pass your own.

## Usage

### A form field with dictation

```tsx
import { VoiceTextInput } from '@owlmeans/web-voice'

<VoiceTextInput
  name="description"
  label
  multiline
  rows={5}
  maxLength={4000}
  voice={{ client: voice, scope: projectId, 'data-testid': 'description-voice' }}
/>
```

### Live dictation

```tsx
import { makeVoiceLiveClient } from '@owlmeans/client-voice'

const live = makeVoiceLiveClient(context, voiceProtocols, { authenticate })   // once, outside a render
const { live: streams } = await voice.options()

<VoiceTextInput name="description" multiline
  voice={{ client: voice, mode: streams === true ? 'live' : 'file', liveClient: live, 'data-testid': 'description-voice' }} />
// while the person speaks, over the box's bottom edge: <div data-testid="description-voice-caption" aria-live="polite">…</div>
```

With a bare button, show the text yourself — in a `relative` wrapper exactly the box's size, with the
box as `box`, so the caption overlays its bottom edge and the box pads for it instead of anything moving:

```tsx
const frame = useRef<HTMLDivElement>(null)

<div ref={frame} className="relative">
  <Textarea value={value} onChange={change} />
  {caption != null && <VoiceLiveCaption text={caption} box={frame} lines={2} />}
</div>
<VoiceButton client={voice} mode="live" liveClient={live}
  onInterim={(text, active) => setCaption(active ? text : null)} onText={insert} />
```

The button falls back to file mode without a live client or where the browser cannot stream. The
streamer loads its worklet from a `blob:` URL: a Content Security Policy must allow `blob:` scripts.

### Refusals the application explains

`admit` runs before the microphone; `onError` answering `true` suppresses the toast:

```tsx
<VoiceButton
  client={voice}
  admit={async () => await balanceGate.check()}               // false = the app showed why
  onError={failure => failure.kind === VoiceFailureKind.Refused ? (explainRefusal(failure), true) : false}
  onText={insert}
/>
```

### The recorder alone

```typescript
import { makeBrowserVoiceRecorder, voiceMimeHelper } from '@owlmeans/web-voice'

voiceMimeHelper.pick()                // 'audio/webm;codecs=opus' in Chromium, 'audio/mp4' in older Safari
const recorder = makeBrowserVoiceRecorder({ bitsPerSecond: 24_000 })
await recorder.start()
const recording = await recorder.stop() // { blob, type, seconds, bytes }
```

### The streamer alone

```typescript
import { makeBrowserVoiceStreamer } from '@owlmeans/web-voice'

const streamer = makeBrowserVoiceStreamer()
await streamer.start(frame => channel.send(frame))   // 4 800-byte frames of PCM16 LE at 24 kHz
await streamer.stop()                                 // the last partial frame first, then the microphone is released
```

### Merging text

```typescript
voiceTextHelper.merge('one three', 'two', { start: 3 })   // { value: 'one two three', caret: 7, truncated: false }
```

## API

| Export | Kind | Description |
|---|---|---|
| `VoiceButton` | component | `VoiceButtonProps`: `client`, `recorder?`, `mode?` (`file` \| `live`), `liveClient?`, `streamer?`, `onInterim?`, `maxSeconds?`, `scope?`, `language?`, `admit?`, `transcribe?`, `onText`, `onError?`, `disabled?`, `size?` (`icon` \| `sm`), `className?`, `data-testid?` |
| `VoiceLiveCaption` | component | `VoiceLiveCaptionProps`: `text`, `box?` (the textarea it overlays, or an element holding it), `lines?` (most lines, default 2), `className?`, `placeholder?`, `data-testid?` (`voice-live-caption`) |
| `VoiceTextInput` | component | `VoiceTextInputProps`: web-panel `TextInputProps` + `voice`, `multiline?`, `rows?`, `maxLength?` |
| `makeBrowserVoiceRecorder(options?)` | function | A `VoiceRecorder`; `BrowserVoiceRecorderOptions`: `bitsPerSecond?`, `timesliceMs?`, `constraints?`, `types?` |
| `makeBrowserVoiceStreamer(options?)` | function | A `VoiceStreamer`; `BrowserVoiceStreamerOptions`: `constraints?`, `chunkBytes?`, `batchSamples?` |
| `voicePcmHelper` / `createVoicePcmHelper()` | helper | `resampler(inputRate, outputRate?)`, `pcm16(samples)`, `chunker(size, emit)`, `levelOf(samples)` |
| `voiceMimeHelper` / `createVoiceMimeHelper()` | helper | `pick(isTypeSupported?, types?)` |
| `voiceTextHelper` / `createVoiceTextHelper()` | helper | `merge(value, text, { start?, end?, maxLength? })` |
| `makeVoiceText(lng?)` / `useVoiceI18n()` | function, hook | `VoiceText` `{ text(key, values?), duration(ms), locale }` |
| `WEB_VOICE_RESOURCE`, `VOICE_RECORDER_TYPES`, `DEFAULT_VOICE_BITS_PER_SECOND`, `DEFAULT_VOICE_TIMESLICE_MS`, `VOICE_BUTTON_TEST_ID`, `VOICE_LIVE_CAPTION_TEST_ID`, `VOICE_LIVE_CAPTION_LINES` | consts | Defaults |
| `VOICE_STREAM_BATCH_SAMPLES`, `VOICE_STREAM_FLUSH_MS`, `VOICE_STREAM_WORKLET`, `VOICE_STREAM_WORKLET_SOURCE` | consts | The capture worklet |

## Localization

The strings live in the `lib` namespace under `web-voice` (`button.*`, `status.*`, `live.*`, `failure.<kind>`)
and are registered when the package is imported. They are read from the registry, so the button
works without an i18n instance; an application overrides a string with
`i18nHelper.addI18nApp(lng, WEB_VOICE_RESOURCE, { … })`.

## Accessibility

- The button is never natively disabled: `aria-disabled` keeps its label readable.
- `title` and `aria-label` follow the state; the timer and the level ring are hidden from screen
  readers, the `aria-live` line says what happens.
- Esc cancels a running dictation from anywhere on the page, and only the dictation: the key is
  taken on the window's capture phase and stopped, so a dialog around the box stays open.
- The live caption is a polite live region labelled `live.label`; it says `live.listening` until the
  first words arrive. It never takes a pointer (`pointer-events-none`) and never covers typed text:
  the box reserves its strip.

## Related packages

- `@owlmeans/client-voice` — the state machine, the calls and the failure kinds.
- `@owlmeans/common-voice` — the tree and the limits.
- `@owlmeans/web-panel` — the form context and the toaster this package builds on.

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
