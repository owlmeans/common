import type { VoiceTranscript } from '@owlmeans/common-voice'
import type { VoiceTranscribeCallOptions, VoiceClient } from '../client/types.js'
import type { VoiceDictationState } from '../consts.js'
import type { VoiceLiveClient } from '../live/types.js'
import type { VoiceFailure, VoiceRecorder, VoiceRecording, VoiceStreamer } from '../types.js'

/**
 * How a dictation transcribes: `file` records, then sends the recording; `live` streams the
 * microphone over the voice tree's `live` socket and shows the text while the person speaks.
 */
export type VoiceDictationMode = 'file' | 'live'

/** What a dictation control renders. */
export interface VoiceDictationSnapshot {
  state: VoiceDictationState
  /** Milliseconds recorded so far (0 outside a recording). */
  elapsedMs: number
  /** The input level, `0…1` (0 outside a recording). */
  level: number
  /** Why the last dictation ended without text; cleared by the next start. */
  failure: VoiceFailure | null
  /**
   * The text recognized so far — only while a live dictation runs (absent otherwise): the pieces the
   * service sends while the person speaks, joined. The final text goes to `onText` as in file mode.
   */
  interim?: string
}

/** What a dictation records with, sends through and reports to. */
export interface VoiceDictationOptions {
  /** The calls a recording is sent through. */
  client: VoiceClient
  /** The platform's microphone — the recording of file mode, and what live mode falls back to. */
  recorder: VoiceRecorder
  /**
   * `live` streams through `liveClient` and `streamer` when both are given and the streamer is
   * supported here; anything else records a file. Default `file`.
   */
  mode?: VoiceDictationMode
  /** The live socket client (`makeVoiceLiveClient`) — live mode only. */
  liveClient?: VoiceLiveClient
  /** The platform's microphone as a PCM stream — live mode only. */
  streamer?: VoiceStreamer
  /** The auto-stop, in seconds; default `VOICE_LIMITS.maxSeconds` (live: also at most the service's `ready.maxSeconds`). */
  maxSeconds?: number
  /** Opaque attribution sent with each recording (a project id). */
  scope?: string
  /** A language hint sent with each recording. */
  language?: string
  /**
   * Asked before the microphone (and before a live socket opens): `false` ends the start quietly
   * (the application explained the refusal itself — a balance, a consent).
   */
  admit?: () => Promise<boolean>
  /** Replaces `client.transcribe` — an application's own sending (a consent retry around a 428). File mode only. */
  transcribe?: (recording: VoiceRecording, options: VoiceTranscribeCallOptions) => Promise<VoiceTranscript>
  /** The recognized text, trimmed and never empty. */
  onText: (text: string, transcript: VoiceTranscript) => void
  /** A dictation that ended without text (an empty transcript included). */
  onError?: (failure: VoiceFailure) => void
  /** How often the elapsed time and the level are read while recording; default 100 ms. */
  tickMs?: number
}

/** What a person does with a dictation control. */
export interface VoiceDictationControls {
  /** Admission, the microphone, then recording — from idle only. */
  start: () => Promise<void>
  /** Stop recording and transcribe — from recording only. */
  stop: () => Promise<void>
  /** Idle → start, recording → stop, arming → cancel; ignored while transcribing. */
  toggle: () => Promise<void>
  /** Back to idle at once: the recording is discarded, an upload aborted, nothing reported. */
  cancel: () => void
}

/**
 * The dictation state machine — idle → arming → recording → transcribing → idle — outside React.
 * Auto-stops at `maxSeconds`; a recording shorter than `VOICE_LIMITS.minBytes` or an empty transcript
 * ends as `VoiceFailureKind.Empty`. In live mode arming opens the socket and the stream, recording
 * carries `interim`, and a session the service ends by itself (its ceiling, silence, a failure)
 * ends the dictation the same way a stop would.
 */
export interface VoiceDictation extends VoiceDictationControls {
  /** The current snapshot (a new object on every change). */
  state: () => VoiceDictationSnapshot
  /** Called on every change; answers the unsubscribe. */
  subscribe: (listener: () => void) => () => void
  /** Replace the options — the latest callbacks of a component that re-renders. */
  configure: (options: VoiceDictationOptions) => void
  /** Cancel whatever runs and drop the listeners. */
  dispose: () => void
}

/** What `useVoiceDictation` answers: the snapshot and the controls. */
export interface VoiceDictationResult extends VoiceDictationSnapshot, VoiceDictationControls {}
