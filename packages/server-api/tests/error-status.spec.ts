import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import {
  AuthenExists, AuthenFailed, AuthenPayloadError, AuthenSignatureError, AuthForbidden, AuthorizationError, AuthRefused,
  AuthUnknown,
} from '@owlmeans/auth'
import { ResilientError, SEPARATOR } from '@owlmeans/error'
import { provideResponse } from '@owlmeans/entrypoint'
import { httpErrorHelper } from '../src/utils/error.js'
import { INCIDENT_ID_HEADER } from '../src/utils/consts.js'
import { payloadHelper } from '../src/utils/payload.js'
import { AccessError, AuthFailedError } from '../src/errors.js'
import { DENIAL_KIND_HEADER, ACCESS_DENIED_KIND, apiStatusHelper } from '@owlmeans/api'
import {
  MigrationError, MisshapedRecord, RecordExists, RecordUpdateFailed, UnknownRecordError,
  UnsupportedArgumentError, UnsupportedMethodError,
} from '@owlmeans/resource'

class OutOfCredit extends ResilientError {
  public static override typeName = 'ServerApiSpecOutOfCredit'
  public static httpStatus = 402

  constructor(message: string = 'error') {
    super(OutOfCredit.typeName, `out-of-credit:${message}`)
  }
}

/** Inherits 402 without redeclaring it. */
class OutOfCreditForStory extends OutOfCredit {
  public static override typeName = 'ServerApiSpecOutOfCreditForStory'

  constructor() {
    super('story')
    this.type = OutOfCreditForStory.typeName
  }
}

/** Redeclares its parent's status to a conflict. */
class Busy extends OutOfCredit {
  public static override typeName = 'ServerApiSpecBusy'
  public static override httpStatus = 409

  constructor() {
    super('busy')
    this.type = Busy.typeName
  }
}

/** An auth refusal that also declares a status: the auth mapping still wins. */
class DeclaringForbidden extends AuthForbidden {
  public static override typeName = 'ServerApiSpecDeclaringForbidden'
  public static httpStatus = 402

  constructor() {
    super('declaring')
    this.type = DeclaringForbidden.typeName
  }
}

class TemporarilyUnavailable extends ResilientError {
  public static override typeName = 'ServerApiSpecTemporarilyUnavailable'
  public static httpStatus = 503
  public static allowServerErrorStatus = true

  constructor() {
    super(TemporarilyUnavailable.typeName, 'temporarily-unavailable')
  }
}

class Throttled extends ResilientError {
  public static override typeName = 'ServerApiSpecThrottled'
  public static httpStatus = 429
  public readonly retryAfter = 17.2

  constructor() {
    super(Throttled.typeName, 'throttled')
  }
}

const declaring = (typeName: string, httpStatus: unknown) => {
  class Declaring extends ResilientError {
    public static override typeName = typeName
    public static httpStatus = httpStatus

    constructor(message: string = 'error') {
      super(typeName, message)
    }
  }
  return Declaring
}

/**
 * A duplicate module copy of the error family — what a process loading `@owlmeans/error` through
 * several `node_modules` paths holds: the same registered names, none of the imported classes.
 */
class ForeignResilientError extends Error {
  public static typeName = 'ResilientError'
  public type: string

  constructor(type: string, message: string) {
    super(message)
    this.type = type
  }
}

class ForeignAuthFailedError extends ForeignResilientError {
  public static override typeName = 'AuthFailedError'

  constructor() {
    super(ForeignAuthFailedError.typeName, 'api:auth:error')
  }
}

class ForeignAuthorizationError extends ForeignResilientError {
  public static override typeName = 'AuthorizationError'

  constructor(message: string = 'error') {
    super(ForeignAuthorizationError.typeName, `auth:authorization:${message}`)
  }
}

class ForeignAuthForbidden extends ForeignAuthorizationError {
  public static override typeName = 'ForbiddenAuthorizationError'

  constructor(message: string = 'error') {
    super(`forbidden:${message}`)
    this.type = ForeignAuthForbidden.typeName
  }
}

/** A subclass whose own name embeds nothing of its parent's, like `EntitlementRefusal`. */
class ForeignEntitlementRefusal extends ForeignAuthForbidden {
  public static override typeName = 'EntitlementRefusal'

  constructor() {
    super('entitlement')
    this.type = ForeignEntitlementRefusal.typeName
  }
}

/** A declared refusal no registry of this process knows. */
class ForeignOutOfCredit extends ForeignResilientError {
  public static override typeName = 'ServerApiSpecForeignOutOfCredit'
  public static httpStatus = 402

  constructor() {
    super(ForeignOutOfCredit.typeName, 'out-of-credit:foreign')
  }
}

const typed = (type: string) => Object.assign(new Error('typed'), { type })

ResilientError.registerErrorClass(OutOfCredit)
ResilientError.registerErrorClass(OutOfCreditForStory)
ResilientError.registerErrorClass(Busy)
ResilientError.registerErrorClass(DeclaringForbidden)

let server: FastifyInstance
let thrown: unknown

beforeAll(async () => {
  server = Fastify()
  server.get('/handle', async (_req, reply) => {
    httpErrorHelper.handleError(thrown as Error, reply)
    return reply
  })
  server.get('/handle-development', async (_req, reply) => {
    httpErrorHelper.handleError(thrown as Error, reply, 'development')
    return reply
  })
  server.get('/execute', async (_req, reply) => {
    const response = provideResponse(reply)
    response.reject(thrown as Error)
    payloadHelper.executeResponse(response, reply)
    return reply
  })
  await server.ready()
})

afterAll(async () => {
  await server.close()
})

const answer = async (error: unknown, path: string = '/handle') => {
  thrown = error
  const reply = await server.inject({ method: 'GET', url: path })
  return {
    status: reply.statusCode,
    body: reply.body,
    incidentId: reply.headers[INCIDENT_ID_HEADER.toLowerCase()] as string,
    retryAfter: reply.headers['retry-after'],
    denialKind: reply.headers[DENIAL_KIND_HEADER.toLowerCase()],
  }
}

describe('@owlmeans/server-api — production error exposure', () => {
  test('returns only an incident id in production and correlates it with the header', async () => {
    const response = await answer(new Error('private-marker'))
    expect(response.body).toBe(response.incidentId)
    expect(response.body).not.toContain('private-marker')
    expect(response.body).not.toContain(SEPARATOR)
    expect(response.body).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  test('a typed refusal keeps its type and message in production, never its stack; a fault keeps neither', async () => {
    const refused = await answer(new OutOfCreditForStory())
    expect(refused.status).toBe(402)
    const [type, message, stack, incidentId] = refused.body.split(SEPARATOR, 4)
    expect(type).toBe(OutOfCreditForStory.typeName)
    expect(message).toBe('out-of-credit:story')
    expect(stack).toBe('')
    expect(incidentId).toBe(refused.incidentId)
    expect(refused.body).not.toContain('error-status.spec')

    // What `@owlmeans/api` does with a non-2xx body carrying the separator: the class comes back.
    const rebuilt = Object.assign(ResilientError.ensure(refused.body, true), { responseStatus: refused.status })
    expect(rebuilt).toBeInstanceOf(OutOfCreditForStory)
    expect(rebuilt.incidentId).toBe(refused.incidentId)
    expect(apiStatusHelper.httpStatusOf(rebuilt)).toBe(402)

    // A fault stays the incident id alone — typed or not, declared 5xx included.
    for (const fault of [new ResilientError('Plain', 'plain-marker'), new TemporarilyUnavailable()]) {
      const answered = await answer(fault)
      expect(answered.status).toBeGreaterThanOrEqual(500)
      expect(answered.body).toBe(answered.incidentId)
    }
  })

  test('includes stacks only under explicit development exposure and safely serializes SyntaxError', async () => {
    const development = await answer(new Error('development-marker'), '/handle-development')
    const [type, message, stack, incidentId] = development.body.split(SEPARATOR, 4)
    expect(type).toBe(ResilientError.typeName)
    expect(message).toBe('development-marker')
    expect(stack).toContain('development-marker')
    expect(incidentId).toBe(development.incidentId)

    const syntax = await answer(new SyntaxError('bad wiring'))
    expect(syntax.status).toBe(500)
    expect(syntax.body).toBe(syntax.incidentId)
    expect(syntax.body).not.toContain('bad wiring')

    expect(httpErrorHelper.errorExposure()).toBe('production')
    expect(httpErrorHelper.errorExposure({ http: { errors: { exposure: 'development' } } })).toBe('development')
  })
})

describe('@owlmeans/server-api — handleError status', () => {
  test('keeps the auth mappings: forbidden 403, unauthenticated 401', async () => {
    expect((await answer(new AuthForbidden('x'))).status).toBe(403)
    expect((await answer(new AccessError())).status).toBe(403)
    expect((await answer(new AuthorizationError('x'))).status).toBe(401)
    expect((await answer(new AuthFailedError())).status).toBe(401)
    expect((await answer(new DeclaringForbidden())).status).toBe(403)
    expect((await answer(new AuthForbidden('permission'))).denialKind).toBe(ACCESS_DENIED_KIND)
    expect((await answer(new AccessError())).denialKind).toBe(ACCESS_DENIED_KIND)
    expect((await answer(new DeclaringForbidden())).denialKind).toBeUndefined()
    expect((await answer(new ForeignEntitlementRefusal())).denialKind).toBeUndefined()
  })

  test('honours a 4xx a class declares — inherited, redeclared, or after a marshal hop', async () => {
    const refused = await answer(new OutOfCredit('create'))
    expect(refused.status).toBe(402)
    expect(refused.body.split(SEPARATOR, 2)).toEqual([OutOfCredit.typeName, 'out-of-credit:create'])

    expect((await answer(new OutOfCreditForStory())).status).toBe(402)
    expect((await answer(new Busy())).status).toBe(409)
    expect((await answer(ResilientError.marshal(new Busy()))).status).toBe(409)
    expect((await answer(new ForeignOutOfCredit())).status).toBe(402)
  })

  test('answers 500 for no declaration, or one outside the client-error range', async () => {
    expect((await answer(new ResilientError('Plain', 'plain'))).status).toBe(500)
    expect((await answer(new Error('boom'))).status).toBe(500)
    for (const status of [500, 503, 200, 302, 399, 600, 402.5, '402', null]) {
      const Declaring = declaring(`ServerApiSpecDeclaring${String(status)}`, status)
      expect((await answer(new Declaring())).status).toBe(500)
    }
    for (const type of ['AuthFailedErrorX', 'NotAuthorizationError', 'Forbidden', 'ResilientError']) {
      expect((await answer(typed(type))).status).toBe(500)
      expect((await answer(new ForeignResilientError(type, 'near-miss'))).status).toBe(500)
    }
  })

  test('an unknown authentication method or identity answers 400, as thrown and after a marshal hop', async () => {
    expect((await answer(new AuthUnknown('email-otp'))).status).toBe(400)
    expect((await answer(ResilientError.marshal(new AuthUnknown('entity')))).status).toBe(400)
    expect((await answer(new AuthUnknown(), '/execute')).status).toBe(400)
  })

  // A refused sign-in (a banned account, blocked access, a deployment's own refusal) is 403 with the
  // access-denied marker; a production body names the refusal too, without a stack. Every other
  // failed sign-in keeps the status it had.
  test('a refused sign-in answers 403 with the access-denied marker; other failed sign-ins keep theirs', async () => {
    const refused = await answer(new AuthRefused('account:disabled'))
    expect(refused.status).toBe(403)
    expect(refused.denialKind).toBe(ACCESS_DENIED_KIND)
    expect(refused.body).toContain('account:disabled')
    expect(refused.body.split(SEPARATOR)[2]).toBe('')
    expect((await answer(new AuthRefused('operator:refused'), '/execute')).status).toBe(403)

    const development = await answer(new AuthRefused('profile:disabled'), '/handle-development')
    expect(development.denialKind).toBe(ACCESS_DENIED_KIND)
    const rebuilt = ResilientError.ensure(development.body)
    expect(rebuilt).toBeInstanceOf(AuthRefused)
    expect(rebuilt.message).toBe('auth:manager:authen:profile:disabled')

    for (const failed of [new AuthenFailed('challenge'), new AuthenExists('x'), new AuthenPayloadError('userId')]) {
      const answered = await answer(failed)
      expect({ type: failed.type, status: answered.status, denialKind: answered.denialKind })
        .toEqual({ type: failed.type, status: 500, denialKind: undefined })
    }
  })

  // A request signature the Ed25519 guard refuses (a malformed header, a timestamp that is not an
  // exact instant, a missing or replayed nonce, an expired signature) is the caller's unusable
  // credential: 401, like a signature that fails to verify, and still typed for the caller.
  test('a refused request signature answers 401 and stays typed', async () => {
    for (const reason of ['signature', 'timestamp', 'nonce', 'expired']) {
      const answered = await answer(new AuthenSignatureError(reason))
      expect({ status: answered.status, denialKind: answered.denialKind }).toEqual({ status: 401, denialKind: undefined })
    }
    const development = await answer(new AuthenSignatureError('expired'), '/handle-development')
    const rebuilt = ResilientError.ensure(development.body)
    expect(rebuilt).toBeInstanceOf(AuthenSignatureError)
    expect(rebuilt).toBeInstanceOf(AuthenPayloadError)
  })

  test('honours an explicitly exposed 5xx without opening arbitrary server statuses', async () => {
    expect((await answer(new TemporarilyUnavailable())).status).toBe(503)
    const Unexposed = declaring('ServerApiSpecUnexposed503', 503)
    expect((await answer(new Unexposed())).status).toBe(500)
  })

  test('emits Retry-After for a throttled response', async () => {
    const response = await answer(new Throttled())
    expect(response.status).toBe(429)
    expect(response.retryAfter).toBe('18')
  })

  test('executeResponse answers a rejected response with the same status', async () => {
    expect((await answer(new OutOfCredit('create'), '/execute')).status).toBe(402)
    expect((await answer(new AuthForbidden('x'), '/execute')).status).toBe(403)
    expect((await answer(new ResilientError('Plain', 'plain'), '/execute')).status).toBe(500)
  })
})

describe('@owlmeans/server-api — auth status across a rebuild and duplicate module copies', () => {
  test('an AuthFailedError answers 401 as thrown and after a marshal round trip', async () => {
    expect((await answer(new AuthFailedError())).status).toBe(401)
    expect((await answer(ResilientError.marshal(new AuthFailedError()))).status).toBe(401)
    expect(httpErrorHelper.errorStatus(ResilientError.ensure(ResilientError.marshal(new AuthFailedError())))).toBe(401)
    expect((await answer(new AuthFailedError(), '/execute')).status).toBe(401)
  })

  test('a class from another module copy answers by its registered type name', async () => {
    // The rebuild alone loses it — the regression this resolution exists for.
    expect(httpErrorHelper.errorStatus(ResilientError.ensure(new ForeignAuthFailedError()))).toBe(500)
    expect((await answer(new ForeignAuthFailedError())).status).toBe(401)
    expect((await answer(new ForeignAuthorizationError())).status).toBe(401)
    expect((await answer(new ForeignAuthForbidden())).status).toBe(403)
    expect((await answer(new ForeignAuthForbidden(), '/execute')).status).toBe(403)
  })

  test('the family is read off the instance type or the constructor chain, 403 before 401', async () => {
    expect((await answer(typed('AuthFailedError'))).status).toBe(401)
    expect((await answer(typed('ForbiddenAuthorizationError'))).status).toBe(403)
    expect((await answer(typed('AccessAuthFailedError'))).status).toBe(403)
    // Its own type names nothing of the family; only the chain does.
    expect((await answer(new ForeignEntitlementRefusal())).status).toBe(403)
  })
})

describe('@owlmeans/server-api — storage refusals of @owlmeans/resource', () => {
  test('an absent record answers 404 and a taken id or key 409 — as thrown and after a marshal hop', async () => {
    expect((await answer(new UnknownRecordError('shelf/3'))).status).toBe(404)
    expect((await answer(new RecordExists('id-present'))).status).toBe(409)
    expect((await answer(ResilientError.marshal(new UnknownRecordError('shelf/3')))).status).toBe(404)
    expect((await answer(ResilientError.marshal(new RecordExists('isbn')))).status).toBe(409)
    expect((await answer(new UnknownRecordError('shelf/3'), '/execute')).status).toBe(404)
  })

  test('a storage fault still answers 500', async () => {
    for (const fault of [
      new MisshapedRecord('x'), new RecordUpdateFailed('x'), new UnsupportedArgumentError('ttl'),
      new UnsupportedMethodError('watch'), new MigrationError('x'),
    ]) {
      expect([fault.type, (await answer(fault)).status]).toEqual([fault.type, 500])
    }
  })

  test('a development body rebuilds into the same class, and the status the client stamps agrees with it', async () => {
    for (const [error, status] of [
      [new UnknownRecordError('shelf/3'), 404], [new RecordExists('isbn'), 409],
    ] as const) {
      const response = await answer(error, '/handle-development')
      expect(response.status).toBe(status)
      // What `@owlmeans/api` does with a non-2xx body carrying the separator.
      const rebuilt = Object.assign(ResilientError.ensure(response.body, true), { responseStatus: response.status })
      expect(rebuilt.constructor).toBe(error.constructor)
      expect(rebuilt.message).toBe(error.message)
      expect(apiStatusHelper.httpStatusOf(rebuilt)).toBe(status)
    }
    const rebuilt = ResilientError.ensure((await answer(new UnknownRecordError('shelf/3'), '/handle-development')).body, true)
    expect((rebuilt as UnknownRecordError).id).toBe('shelf/3')
  })

  test('a production body is the refusal without its stack, under the declared status', async () => {
    const response = await answer(new UnknownRecordError('shelf/3'))
    expect(response.status).toBe(404)
    const rebuilt = ResilientError.ensure(response.body, true)
    expect(rebuilt).toBeInstanceOf(UnknownRecordError)
    expect((rebuilt as UnknownRecordError).id).toBe('shelf/3')
    expect(response.body.split(SEPARATOR)[2]).toBe('')
  })
})
