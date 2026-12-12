import type { VoiceOptions, VoiceTranscript } from '@owlmeans/common-voice'
import type { TransferProgressListener } from '@owlmeans/entrypoint'
import type { VoiceRecording } from '../types.js'

/** How one recording is sent. */
export interface VoiceTranscribeCallOptions {
  /** Opaque attribution the service's hooks read (a project id). */
  scope?: string
  /** A language hint; absent = the provider detects it. */
  language?: string
  /** Aborts the upload. */
  signal?: AbortSignal
  /** Upload progress of the recording. */
  onUploadProgress?: TransferProgressListener
}

/** The voice calls over a tree the context binds with client entrypoints (`bindAll(protocols)`). */
export interface VoiceClient {
  /** Whether dictation is on, and its ceilings. */
  options: () => Promise<VoiceOptions>
  /**
   * Send one recording and answer its transcript. The body travels under the recording's base type
   * (`audio/webm`), with the measured seconds in the query.
   */
  transcribe: (recording: VoiceRecording, options?: VoiceTranscribeCallOptions) => Promise<VoiceTranscript>
}
