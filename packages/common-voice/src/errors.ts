import { ResilientError } from '@owlmeans/error'
import type { VoiceLiveFailure } from './types.js'

/** The voice family — `voice:<area>:<detail>`. */
export class VoiceError extends ResilientError {
  public static override typeName: string = 'VoiceError'

  constructor(message: string = 'error') {
    super(VoiceError.typeName, `voice:${message}`)
  }
}

/** A recording too short to hold speech — nothing to transcribe. */
export class VoiceEmptyError extends VoiceError {
  public static override typeName: string = `${VoiceError.typeName}Empty`
  public static httpStatus = 400

  constructor(message: string = 'error') {
    super(`empty:${message}`)
    this.type = VoiceEmptyError.typeName
  }
}

/** A recording longer (or larger) than the service takes — refused before any provider call, never charged. */
export class VoiceTooLongError extends VoiceError {
  public static override typeName: string = `${VoiceError.typeName}TooLong`
  public static httpStatus = 413

  constructor(message: string = 'error') {
    super(`too-long:${message}`)
    this.type = VoiceTooLongError.typeName
  }
}

/** A body that is not an accepted audio type, or whose bytes are not the container its type claims. */
export class VoiceUnsupportedTypeError extends VoiceError {
  public static override typeName: string = `${VoiceError.typeName}UnsupportedType`
  public static httpStatus = 415

  constructor(message: string = 'error') {
    super(`unsupported-type:${message}`)
    this.type = VoiceUnsupportedTypeError.typeName
  }
}

/** The transcription provider failed (refused, timed out, unreachable) — a broken peer, never charged. */
export class VoiceProviderError extends VoiceError {
  public static override typeName: string = `${VoiceError.typeName}Provider`
  public static httpStatus = 502
  public static allowServerErrorStatus = true

  constructor(message: string = 'error') {
    super(`provider-failed:${message}`)
    this.type = VoiceProviderError.typeName
  }
}

/** Transcription is off here: no provider is configured, or the application disabled it. */
export class VoiceUnavailableError extends VoiceError {
  public static override typeName: string = `${VoiceError.typeName}Unavailable`
  public static httpStatus = 503
  public static allowServerErrorStatus = true

  constructor(message: string = 'error') {
    super(`unavailable:${message}`)
    this.type = VoiceUnavailableError.typeName
  }
}

/**
 * A live session that ended in a failure frame, or broke off before one. The message is the frame's
 * code as the server sent it (`voice:unavailable:disabled`, an application's `out-of-tokens:…`); the
 * frame's status rides as `responseStatus`, the field `@owlmeans/api`'s status reading answers first —
 * so a live refusal is classified exactly like the transcribe route's answer with the same status.
 */
export class VoiceLiveError extends VoiceError {
  public static override typeName: string = `${VoiceError.typeName}Live`

  /** The HTTP status the failure frame named; absent when the session broke off without one. */
  public responseStatus?: number

  constructor(message: string = 'voice:live:failed') {
    super()
    this.type = VoiceLiveError.typeName
    this.message = message
  }

  /** The error a failure frame stands for: its code as the message, its status as `responseStatus`. */
  public static fromFailure(failure: VoiceLiveFailure): VoiceLiveError {
    const error = new VoiceLiveError(failure.code)
    error.responseStatus = failure.status

    return error
  }
}

ResilientError.registerErrorClass(VoiceError)
ResilientError.registerErrorClass(VoiceEmptyError)
ResilientError.registerErrorClass(VoiceTooLongError)
ResilientError.registerErrorClass(VoiceUnsupportedTypeError)
ResilientError.registerErrorClass(VoiceProviderError)
ResilientError.registerErrorClass(VoiceUnavailableError)
ResilientError.registerErrorClass(VoiceLiveError)
