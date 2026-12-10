---
name: web-voice
description: "How to use @owlmeans/web-voice — voice input for web-panel apps: makeBrowserVoiceRecorder (getUserMedia mono + echo cancellation + noise suppression, MediaRecorder at 32 kbit/s, level meter, measured seconds, tracks stopped), voiceMimeHelper.pick, voiceTextHelper.merge (caret-aware insertion), the shadcn VoiceButton (data-state, aria-pressed, Mic / Square + timer + level ring / spinner, Esc cancels, aria-live status, toast on unhandled failures, never natively disabled) and VoiceTextInput (web-panel form field or textarea with dictation), strings in eight languages (WEB_VOICE_RESOURCE, makeVoiceText, useVoiceI18n). Auto-invoked when adding a dictation button or a voice-enabled field to a web screen."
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
| `VoiceButton` | `client`, `recorder?` (default: one browser recorder per button), `maxSeconds?`, `scope?`, `language?`, `admit?`, `transcribe?`, `onText`, `onError?` (`true` = handled, else toast), `disabled?`, `size?` (`icon` \| `sm`), `className?`, `data-testid?` (`voice-button`) |
| `VoiceTextInput` | web-panel `TextInputProps` + `voice` (button props without `onText`), `multiline?`, `rows?`, `maxLength?` |
| `makeBrowserVoiceRecorder(opts?)` | `VoiceRecorder`; `bitsPerSecond` 32 000, `timesliceMs` 1000, `constraints`, `types` |
| `voiceMimeHelper.pick(isTypeSupported?, types?)` | first of `audio/webm;codecs=opus`, `audio/webm`, `audio/ogg;codecs=opus`, `audio/mp4`; `''` none; `null` without `MediaRecorder` |
| `voiceTextHelper.merge(value, text, { start?, end?, maxLength? })` | `{ value, caret, truncated }` |
| `makeVoiceText(lng?)` · `useVoiceI18n()` | `VoiceText { text(key, values?), duration(ms) → m:ss, locale }` |
| `WEB_VOICE_RESOURCE`, `VOICE_RECORDER_TYPES`, `DEFAULT_VOICE_BITS_PER_SECOND`, `DEFAULT_VOICE_TIMESLICE_MS`, `VOICE_LEVEL_FFT_SIZE`, `VOICE_LEVEL_GAIN`, `VOICE_BUTTON_TEST_ID` | defaults |

## Usage

```tsx
const voice = makeVoiceClient(context, voiceProtocols)    // once, outside a render

<VoiceButton client={voice} scope={projectId} data-testid="create-project-voice"
  admit={checkBalance} onError={failure => failure.kind === 'refused' ? (explain(failure), true) : false}
  onText={text => setValue(value => voiceTextHelper.merge(value, text).value)} />

<VoiceTextInput name="description" label multiline voice={{ client: voice, scope: projectId }} />
```

Consumer stylesheet: `@source "<relative>/node_modules/@owlmeans/web-voice/src";`.

## Behaviour

- **Recorder**: `start` asks `getUserMedia({ audio: { channelCount: 1, echoCancellation,
  noiseSuppression, autoGainControl } })`, records the picked type at 32 kbit/s in 1 s chunks (Safari
  drops chunks at ≤100 ms), meters RMS from an `AnalyserNode` (optional — no Web Audio = level 0).
  `stop` joins the chunks into one Blob of the recorder's base type, stops every track and closes the
  audio context; `cancel` discards. Seconds from `performance.now()`.
- **Button**: `data-state` = the dictation state; idle = Mic (ghost), arming / transcribing =
  spinner, recording = Square + a ring scaled by the level (destructive). The button never changes
  size between states: `icon` keeps its square and shows `m:ss` as a badge above it, `sm` shows
  `m:ss` inline in place of the label — a box beside it never reflows. `title` and
  `aria-label` follow the state; one `aria-live` line says recording (with the limit), recognizing,
  inserted, cancelled or the failure. Esc (window listener while active) cancels. `disabled` blocks
  starting only; rendered `aria-disabled`.
- **Field**: remembers the selection on select/blur; inserts at it (append when never focused),
  refocuses and places the caret after the text; read-only + `aria-disabled` while the form loader runs.
- **Strings**: `lib:web-voice` (`button.*`, `status.*`, `failure.<VoiceFailureKind>`), registered on
  import for en, pl, ru, be, uk, es, de, fr; read from the registry — no i18n instance needed —
  with regional → base → English fallback; `{max}` filled after lookup.

## Pitfalls

- Never pass `disabled` to a native control here — the boundary test refuses it; use `aria-disabled`.
- Build the client once; the button builds its own recorder once per mount (no device access until
  the first press).
- `onError` returning `true` suppresses the toast — return it only when the application showed its
  own message.
- A new UI string goes into all eight JSON files (the parity test checks keys and placeholders).

## Maintaining this package

- **Tests** — `tests/helpers.spec.ts` (mime order and fallbacks, merge spacing / selection /
  maxLength / surrogate pairs), `tests/i18n.spec.ts` (eight-language key and placeholder parity,
  every failure kind, every literal key used, registry read without an instance, durations),
  `tests/package-boundary.spec.ts` (no `@/` imports in src or build, no other panel, no console, no
  native disabled, no provider name).
- **Invariants** — provider-agnostic; private primitives only under `src/@/` with relative imports;
  no theme tokens outside `src/@/globals.css` (dev only); THIRD-PARTY-NOTICES.txt kept.
- **Extending** — a new part goes into `src/components/`; a recorder option into
  `BrowserVoiceRecorderOptions` and the README.

## Depends On

- `@owlmeans/client-voice`, `@owlmeans/common-voice`, `@owlmeans/web-panel`, `@owlmeans/client-i18n`,
  `@owlmeans/i18n`, `sonner`

## Related

- [[client-voice]] — the state machine and failure kinds this package renders
- [[common-voice]] — the tree and limits
- [[web-panel]] — form context, `TextInput`, the toaster
- [[shadcn-web]] — private primitives, `@source`, notices
- [[web-upload]] — the sibling package with the same shadcn layout
