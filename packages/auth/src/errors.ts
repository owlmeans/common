
import { ResilientError } from '@owlmeans/error'

export class AuthError extends ResilientError {
  public static override typeName: string = 'AuthError'

  constructor(message: string = 'error') {
    super(AuthError.typeName, `auth:${message}`)
  }
}

/**
 * The request names an authentication method, provider or identity this server does not know — an
 * unregistered plugin type, a sign-in method a gate refuses, a request carrying no organization.
 * That is the caller's request, not a crashed server, so it answers 400 (`httpStatus`, read by
 * `@owlmeans/server-api`). It is outside the authorization family on purpose: a failed credential
 * stays 401 (`AuthorizationError`) and a refused permission 403 (`AuthForbidden`).
 */
export class AuthUnknown extends AuthError {
  public static override typeName: string = `${AuthError.typeName}Unknown`
  public static httpStatus = 400

  constructor(message: string = 'error') {
    super(`unknown:${message}`)
    this.type = AuthUnknown.typeName
  }
}

export class AuthManagerError extends AuthError {
  public static override typeName: string = 'AuthManagerError'

  constructor(message: string = 'error') {
    super(`manager:${message}`)
    this.type = AuthManagerError.typeName
  }
}

/** An authentication authority could not be consulted, so access must fail closed. */
export class AuthUnavailable extends AuthError {
  public static override typeName: string = `${AuthError.typeName}Unavailable`
  public static httpStatus = 503
  public static allowServerErrorStatus = true

  constructor(message: string = 'unavailable') {
    super(`unavailable:${message}`)
    this.type = AuthUnavailable.typeName
  }
}

export class AuthManagerUnsupported extends AuthManagerError {
  public static override typeName: string = `${AuthManagerError.typeName}Unsupported`

  constructor(message: string = 'error') {
    super(`unsupported:${message}`)
    this.type = AuthManagerUnsupported.typeName
  }
}

export class AuthenFailed extends AuthManagerError {
  public static override typeName: string = `${AuthManagerError.typeName}AuthenFailed`

  constructor(message: string = 'error') {
    super(`authen:${message}`)
    this.type = AuthenFailed.typeName
  }
}

/**
 * A sign-in that was understood and is refused for this person — a banned account
 * (`account:disabled`), the app's own access blocked (`profile:disabled`), or a deployment's own
 * refusal (an operator area that admits only its staff). Trying again with the same account changes
 * nothing, which is what a browser has to be able to tell from a failed attempt.
 *
 * Still an {@link AuthenFailed}, with the same message (`auth:manager:authen:<code>`), so every
 * caller that catches or matches a failed sign-in keeps working. It answers 403 (`httpStatus`, read
 * by `@owlmeans/server-api`), and the HTTP boundary marks it `X-OwlMeans-Denial: access-denied`,
 * which survives production exposure where the body is only an incident id. A deployment throws it
 * for its own sign-in refusals: `throw new AuthRefused('operator:refused')`.
 */
export class AuthRefused extends AuthenFailed {
  public static override typeName: string = `${AuthenFailed.typeName}Refused`
  public static httpStatus = 403

  constructor(message: string = 'refused') {
    super(message)
    this.type = AuthRefused.typeName
  }
}

export class AuthenExists extends AuthenFailed {
  public static override typeName: string = `${AuthenFailed.typeName}Exists`

  constructor(message: string = 'error') {
    super(`exists:${message}`)
    this.type = AuthenExists.typeName
  }
}

export class AuthenPayloadError extends AuthenFailed {
  public static override typeName: string = `${AuthenFailed.typeName}Payload`

  constructor(message: string = 'error') {
    super(`payload:${message}`)
    this.type = AuthenPayloadError.typeName
  }
}

/**
 * A signed request whose signature this server cannot accept: a malformed signature header, a
 * timestamp that is not an exact ISO instant, a missing or replayed nonce, or a signature outside its
 * validity window. The request's credential is unusable for this call, so it answers 401
 * (`httpStatus`, read by server-api), the same as a signature that fails to verify. It stays an
 * `AuthenPayloadError`, so a caller that matches that family keeps working.
 */
export class AuthenSignatureError extends AuthenPayloadError {
  public static override typeName: string = `${AuthenPayloadError.typeName}Signature`
  public static httpStatus = 401

  constructor(message: string = 'error') {
    super(message)
    this.type = AuthenSignatureError.typeName
  }
}

export class AuthPluginError extends AuthManagerError {
  public static override typeName: string = `${AuthManagerError.typeName}Plugin`

  constructor(message: string = 'error') {
    super(`plugin:${message}`)
    this.type = AuthPluginError.typeName
  }
}

export class TypeMissmatchError extends AuthPluginError {
  public static override typeName: string = `${AuthPluginError.typeName}TypeMissmatch`

  constructor(message: string = 'error') {
    super(`missmatch:${message}`)
    this.type = TypeMissmatchError.typeName
  }
}

export class AuthorizationError extends AuthError {
  public static override typeName: string = 'AuthorizationError'

  constructor(message: string = 'error') {
    super(`authorization:${message}`)
    this.type = AuthorizationError.typeName
  }
}

export class AuthForbidden extends AuthorizationError {
  public static override typeName: string = `Forbidden${AuthorizationError.typeName}`

  constructor(message: string = 'error') {
    super(`forbidden:${message}`)
    this.type = AuthForbidden.typeName
  }
}

export class ProfileError extends AuthError {
  public static override typeName: string = 'ProfileError'

  constructor(message: string = 'error') {
    super(`profile:${message}`)
    this.type = ProfileError.typeName
  }
}

export class ProfileConsistencyError extends ProfileError {
  public static override typeName: string = `${ProfileError.typeName}Consistency`

  constructor(message: string = 'error') {
    super(`consistency:${message}`)
    this.type = ProfileConsistencyError.typeName
  }
}

ResilientError.registerErrorClass(AuthError)
ResilientError.registerErrorClass(AuthUnknown)
ResilientError.registerErrorClass(AuthManagerError)
ResilientError.registerErrorClass(AuthUnavailable)
ResilientError.registerErrorClass(AuthManagerUnsupported)
ResilientError.registerErrorClass(AuthenFailed)
ResilientError.registerErrorClass(AuthRefused)
ResilientError.registerErrorClass(AuthenExists)
ResilientError.registerErrorClass(AuthenPayloadError)
ResilientError.registerErrorClass(AuthenSignatureError)
ResilientError.registerErrorClass(AuthPluginError)
ResilientError.registerErrorClass(TypeMissmatchError)
ResilientError.registerErrorClass(AuthorizationError)
AuthForbidden.registerErrorClass(AuthForbidden)
ResilientError.registerErrorClass(ProfileError)
ResilientError.registerErrorClass(ProfileConsistencyError)
