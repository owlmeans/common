import type { VoiceTranscript } from '@owlmeans/common-voice'
import type { VoiceClient, VoiceFailure, VoiceRecorder, VoiceRecording, VoiceTranscribeCallOptions } from '@owlmeans/client-voice'
import type { TextInputProps } from '@owlmeans/web-panel'

/** How the browser microphone records. */
export interface BrowserVoiceRecorderOptions {
  /** The recorder's bitrate; default 32 000. */
  bitsPerSecond?: number
  /** The chunk interval in milliseconds; default 1000 (Safari drops chunks at 100 ms or less). */
  timesliceMs?: number
  /** Track constraints merged over mono + echo cancellation + noise suppression + auto gain. */
  constraints?: MediaTrackConstraints
  /** The recorder types tried in order; default `VOICE_RECORDER_TYPES`. */
  types?: string[]
}

/**
 * Every string the parts show, in one language (`makeVoiceText(lng)`; in a component
 * `useVoiceI18n()`). Missing keys and unregistered languages fall back to English.
 */
export interface VoiceText {
  /** A bundle string (`button.start`), `{name}` placeholders filled from `values`; the key itself when unknown. */
  text: (key: string, values?: Record<string, string | number>) => string
  /** A duration as a clock: `0:07`, `4:59`. */
  duration: (ms: number) => string
  /** The language asked for (`en` without one). */
  locale: string
}

/** The dictation button. */
export interface VoiceButtonProps {
  /** The calls a recording is sent through (`makeVoiceClient(ctx, protocols)`). */
  client: VoiceClient
  /** The microphone; default one browser recorder per button (`makeBrowserVoiceRecorder()`). */
  recorder?: VoiceRecorder
  /** The auto-stop, in seconds; default `VOICE_LIMITS.maxSeconds`. */
  maxSeconds?: number
  /** Opaque attribution sent with each recording (a project id). */
  scope?: string
  /** A language hint sent with each recording. */
  language?: string
  /** Asked before the microphone: `false` ends the press quietly (the application explained why). */
  admit?: () => Promise<boolean>
  /** Replaces `client.transcribe` — an application's own sending (a consent retry). */
  transcribe?: (recording: VoiceRecording, options: VoiceTranscribeCallOptions) => Promise<VoiceTranscript>
  /** The recognized text, trimmed and never empty. */
  onText: (text: string, transcript: VoiceTranscript) => void
  /** A dictation that ended without text: `true` = handled, anything else = a toast. */
  onError?: (failure: VoiceFailure) => boolean | void
  /** Ignores presses (rendered `aria-disabled`, never natively disabled). */
  disabled?: boolean
  /** `icon` (default): the icon alone; `sm`: the icon and its label. */
  size?: 'icon' | 'sm'
  className?: string
  /** Default `voice-button`. */
  'data-testid'?: string
}

/** A web-panel form field with dictation: text recognized is inserted at the caret. */
export interface VoiceTextInputProps extends TextInputProps {
  /** The dictation button's props; the field supplies `onText`. */
  voice: Omit<VoiceButtonProps, 'onText'>
  /** A textarea instead of a one-line input. */
  multiline?: boolean
  /** The textarea's rows. */
  rows?: number
  /** The value's ceiling: a longer insertion is cut. */
  maxLength?: number
}
