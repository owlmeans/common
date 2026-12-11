import type { VoiceTranscript } from '@owlmeans/common-voice'
import type {
  VoiceClient, VoiceDictationMode, VoiceFailure, VoiceLiveClient, VoiceRecorder, VoiceRecording, VoiceStreamer,
  VoiceTranscribeCallOptions,
} from '@owlmeans/client-voice'
import type { TextInputProps } from '@owlmeans/web-panel'
import type { RefObject } from 'react'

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

/** How the browser microphone streams for live dictation. */
export interface BrowserVoiceStreamerOptions {
  /** Track constraints merged over mono + echo cancellation + noise suppression + auto gain. */
  constraints?: MediaTrackConstraints
  /** The frame size in bytes; default 100 ms of the live format (4 800). */
  chunkBytes?: number
  /** The samples the worklet batches per message; default `VOICE_STREAM_BATCH_SAMPLES`. */
  batchSamples?: number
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
  /**
   * `live` streams the microphone through `liveClient` and shows the text while the person speaks;
   * without a live client, or where the browser cannot stream, the button records a file. Default `file`.
   */
  mode?: VoiceDictationMode
  /** The live socket client (`makeVoiceLiveClient(ctx, protocols, …)`) — live mode only. */
  liveClient?: VoiceLiveClient
  /** The microphone as a PCM stream; default one browser streamer per button (`makeBrowserVoiceStreamer()`). */
  streamer?: VoiceStreamer
  /**
   * The text recognized so far while a live dictation runs (`active` true), then `('', false)` once
   * it ends — what a caption shows (`VoiceLiveCaption`). The final text still goes to `onText`.
   */
  onInterim?: (text: string, active: boolean) => void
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

/**
 * The text of a live dictation while the person speaks: a strip over the bottom edge of its box, inside
 * the box's border, absolutely positioned in the nearest positioned ancestor (a `relative` wrapper the
 * size of the box).
 */
export interface VoiceLiveCaptionProps {
  /** The text recognized so far. */
  text: string
  /**
   * The textarea the caption overlays, or an element holding it. While the caption shows, the box keeps
   * its outer size and its bottom padding grows by the strip, so typed text never runs under it and no
   * layout shifts. Without it the caller reserves the room (or floats the strip by `className`).
   */
  box?: RefObject<HTMLElement | null>
  /** The most lines the strip shows (default `VOICE_LIVE_CAPTION_LINES`); a short box gets fewer, at least one. */
  lines?: number
  className?: string
  /** Shown while nothing is recognized yet; default the bundle's `live.listening`. */
  placeholder?: string
  /** Default `voice-live-caption`. */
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
