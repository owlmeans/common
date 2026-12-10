# @owlmeans/web-voice

Voice input for OwlMeans web applications built on `@owlmeans/web-panel`: the browser microphone, a
dictation button and a form field with dictation, styled with shadcn/ui on Tailwind v4 and localized
in eight languages (en, pl, ru, be, uk, es, de, fr). It drives the state machine of
`@owlmeans/client-voice` and calls the `@owlmeans/common-voice` tree.

- **Recorder** — `makeBrowserVoiceRecorder()`: `getUserMedia` (mono, echo cancellation, noise
  suppression, auto gain) into a `MediaRecorder` at 32 kbit/s, a level meter, the measured duration;
  every track stops when a recording ends.
- **Button** — `VoiceButton`: microphone, then a stop square with the elapsed time and a ring that
  follows the voice level, then a spinner; Esc cancels; an `aria-live` line announces each step.
- **Field** — `VoiceTextInput`: web-panel's `TextInput` (or a textarea) with the button; the text
  goes in at the caret or replaces the selection.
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

The button renders `data-state` (`idle`, `arming`, `recording`, `transcribing`), `aria-pressed` and
`data-testid="voice-button"` unless you pass your own.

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

### Merging text

```typescript
voiceTextHelper.merge('one three', 'two', { start: 3 })   // { value: 'one two three', caret: 7, truncated: false }
```

## API

| Export | Kind | Description |
|---|---|---|
| `VoiceButton` | component | `VoiceButtonProps`: `client`, `recorder?`, `maxSeconds?`, `scope?`, `language?`, `admit?`, `transcribe?`, `onText`, `onError?`, `disabled?`, `size?` (`icon` \| `sm`), `className?`, `data-testid?` |
| `VoiceTextInput` | component | `VoiceTextInputProps`: web-panel `TextInputProps` + `voice`, `multiline?`, `rows?`, `maxLength?` |
| `makeBrowserVoiceRecorder(options?)` | function | A `VoiceRecorder`; `BrowserVoiceRecorderOptions`: `bitsPerSecond?`, `timesliceMs?`, `constraints?`, `types?` |
| `voiceMimeHelper` / `createVoiceMimeHelper()` | helper | `pick(isTypeSupported?, types?)` |
| `voiceTextHelper` / `createVoiceTextHelper()` | helper | `merge(value, text, { start?, end?, maxLength? })` |
| `makeVoiceText(lng?)` / `useVoiceI18n()` | function, hook | `VoiceText` `{ text(key, values?), duration(ms), locale }` |
| `WEB_VOICE_RESOURCE`, `VOICE_RECORDER_TYPES`, `DEFAULT_VOICE_BITS_PER_SECOND`, `DEFAULT_VOICE_TIMESLICE_MS`, `VOICE_BUTTON_TEST_ID` | consts | Defaults |

## Localization

The strings live in the `lib` namespace under `web-voice` (`button.*`, `status.*`, `failure.<kind>`)
and are registered when the package is imported. They are read from the registry, so the button
works without an i18n instance; an application overrides a string with
`i18nHelper.addI18nApp(lng, WEB_VOICE_RESOURCE, { … })`.

## Accessibility

- The button is never natively disabled: `aria-disabled` keeps its label readable.
- `title` and `aria-label` follow the state; the timer and the level ring are hidden from screen
  readers, the `aria-live` line says what happens.
- Esc cancels a running dictation from anywhere on the page.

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
