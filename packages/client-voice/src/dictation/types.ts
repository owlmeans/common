import type { VoiceTranscript } from '@owlmeans/common-voice'
import type { VoiceTranscribeCallOptions, VoiceClient } from '../client/types.js'
import type { VoiceDictationState } from '../consts.js'
import type { VoiceFailure, VoiceRecorder, VoiceRecording } from '../types.js'

/** What a dictation control renders. */
export interface VoiceDictationSnapshot {
  state: VoiceDictationState
  /** Milliseconds recorded so far (0 outside a recording). */
  elapsedMs: number
  /** The input level, `0…1` (0 outside a recording). */
  level: number
  /** Why the last dictation ended without text; cleared by the next start. */
  failure: VoiceFailure | null
}

/** What a dictation records with, sends through and reports to. */
export interface VoiceDictationOptions {
  /** The calls a recording is sent through. */
  client: VoiceClient
  /** The platform's microphone. */
  recorder: VoiceRecorder
  /** The auto-stop, in seconds; default `VOICE_LIMITS.maxSeconds`. */
  maxSeconds?: number
  /** Opaque attribution sent with each recording (a project id). */
  scope?: string
  /** A language hint sent with each recording. */
  language?: string
  /**
   * Asked before the microphone: `false` ends the start quietly (the application explained the
   * refusal itself — a balance, a consent).
   */
  admit?: () => Promise<boolean>
  /** Replaces `client.transcribe` — an application's own sending (a consent retry around a 428). */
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
 * ends as `VoiceFailureKind.Empty`.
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
