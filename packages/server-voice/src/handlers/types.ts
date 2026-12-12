import type { VoiceLimits, VoiceProtocols, VoiceTranscribeQuery } from '@owlmeans/common-voice'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import type { AbstractRequest, EntrypointProtocolDeclaration } from '@owlmeans/entrypoint'
import type { BoundEntrypointHandler, ServerProtocolEntrypoint } from '@owlmeans/server-entrypoint'
import type { VoiceOutcome, VoiceTranscribeOptions } from '../types.js'

/**
 * What an application decides around each transcription — who may dictate, who pays, which provider.
 * `A` is the application's admission (what `admit` answers and `options`/`settle` receive); every hook
 * also gets the context of the request it serves.
 */
export interface VoiceHandlerHooks<A = unknown, C extends BasicContext<BasicConfig> = BasicContext<BasicConfig>> {
  /**
   * Whether dictation is on for this request — `options` reports it, `transcribe` answers 503 when it
   * is off. Asked only when a configured provider is registered. Default: on.
   */
  enabled?: (request: AbstractRequest, context: C) => boolean | Promise<boolean>
  /**
   * Whether dictation streams live for this request (an organization's setting) — `options` reports
   * it as `live`, the live socket refuses a `start` with 503 when it is off. Asked only when a
   * configured live provider is registered and `enabled` allows dictation. Default: on.
   */
  live?: (request: AbstractRequest, context: C) => boolean | Promise<boolean>
  /**
   * Admit the request BEFORE its body is read: an entitlement or balance check. A refusal throws
   * and is answered as it is (a 402 or 428 of the application); no provider is called.
   */
  admit?: (request: AbstractRequest, query: VoiceTranscribeQuery, context: C) => Promise<A>
  /**
   * The provider options of an admitted request (model, language, keywords, `provider` to name one).
   * Default: the query's language hint.
   */
  options?: (request: AbstractRequest, query: VoiceTranscribeQuery, admission: A, context: C) => Promise<VoiceTranscribeOptions>
  /**
   * Record what a successful transcription cost (a ledger row) — run once the provider answered,
   * before the transcript is. Never run for a refused request or a provider failure.
   */
  settle?: (request: AbstractRequest, admission: A, outcome: VoiceOutcome, context: C) => Promise<void>
  /** Ceilings below the protocol's: `maxSeconds` (default `VOICE_LIMITS.maxSeconds`), `maxBytes`. */
  limits?: Partial<Pick<VoiceLimits, 'maxSeconds' | 'maxBytes'>>
  /** The voice host's alias; default `VOICE_SERVICE`. */
  alias?: string
}

/**
 * The handlers of a `makeVoiceProtocols` tree, each made for the exact protocol it is bound to —
 * context-free: a handler reaches the voice host through the context of the request it serves, so the
 * bindings can be declared before any context exists.
 */
export interface VoiceHandlers {
  /**
   * GET `<path>` — `VoiceOptions`: whether dictation is on, the ceilings, the accepted types, and —
   * when the host has a live provider — whether it streams live.
   */
  options: BoundEntrypointHandler<VoiceProtocols['options']>
  /** POST `<path>/transcribe` — the recording in, `VoiceTranscript` out. */
  transcribe: BoundEntrypointHandler<VoiceProtocols['transcribe']>
  /** The base plus both members, bound — ready for `registerEntrypoints`. */
  serve: () => Array<ServerProtocolEntrypoint<EntrypointProtocolDeclaration>>
}
