import { ResilientError } from '@owlmeans/error'

export class IamMockError extends ResilientError {
  public static override typeName = `IamMock${ResilientError.typeName}`

  constructor(message = 'error') {
    super(IamMockError.typeName, `iam-mock:${message}`)
    this.type = IamMockError.typeName
  }
}

/** A runtime request whose body, params or query the schema refuses. */
export class IamMockPayloadError extends IamMockError {
  public static override typeName = `IamMockPayload${ResilientError.typeName}`
  public static httpStatus = 400

  constructor(message = 'error') {
    super(`payload:${message}`)
    this.type = IamMockPayloadError.typeName
  }
}

/**
 * An IAM refusal on the runtime API: a conflict the caller can act on, never a fault. It keeps the
 * refusal's own type and message, so the caller rebuilds the original error — as the platform does.
 */
export class IamMockRefusal extends ResilientError {
  public static override typeName = `IamMockRefusal${ResilientError.typeName}`
  public static httpStatus = 409

  constructor(refusal: ResilientError) {
    super(refusal.type, refusal.message, refusal.oiriginalStack)
  }
}
