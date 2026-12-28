import { AppType, assertContext, createService, type Service } from '@owlmeans/context'
import { clientRouteHelper } from '@owlmeans/client-route'
import type { ApiClient } from './types.js'
import axios, { AxiosHeaders } from 'axios'
import type { AxiosProgressEvent, AxiosRequestConfig, AxiosRequestTransformer, AxiosResponse } from 'axios'
import type { CommonEntrypoint, TransferProgressListener } from '@owlmeans/entrypoint'
import { isBinaryAnswer, RouteMethod, streamBodyOf } from '@owlmeans/route'
import { logger, logThrottle } from '@owlmeans/log'
import { DEFAULT_ALIAS, UNAUTHORIZED_ERROR } from './consts.js'
import { responseUtils } from './utils/response.js'
import { makeSecurityHelper } from '@owlmeans/config'
import { AUTH_HEADER, BED255_AUTH_SCHEME, DEF_AUTH_SRV, TOKEN_UPDATE, type AuthService } from '@owlmeans/auth-common'
import type { Config, Context } from './types.local.js'
import { bodyUtils } from './utils/body.js'
import { apiRetryHelper } from './retry.js'
import { API_NETWORK_STATUS } from './retry/consts.js'
import { RETRY_LOG_THROTTLE_MS } from './retry/consts.local.js'
import type { NetworkStatusReporter, RetryClassification } from './retry/types.js'
import { ApiNetworkError, ApiUnavailableError } from './errors.js'

const log = logger('api')

/**
 * Whether a request presented a session credential of its own. A service's Ed25519 request signature
 * is not a session: a 401 answering it says that one signature was refused, not that a signed-in
 * person's session ended.
 */
const presented = (headers?: Record<string, unknown>): boolean =>
  headers != null && Object.entries(headers).some(
    ([key, value]) => key.toLowerCase() === AUTH_HEADER && typeof value === 'string' && value !== ''
      && !value.startsWith(`${BED255_AUTH_SCHEME} `)
  )

/**
 * The context's client auth service, when it has one. On a server the `auth` alias names the
 * bearer guard, which keeps no session of its own to update.
 */
const sessionAuthOf = (context: Context): AuthService | null => {
  if (!context.hasService(DEF_AUTH_SRV)) {
    return null
  }
  const auth = context.service<AuthService>(DEF_AUTH_SRV)
  return typeof (auth as Partial<AuthService>).update === 'function' ? auth : null
}

/**
 * The context's network status, when it has one. Looked up per call and tolerant of a service that
 * is registered but not initialized yet: reporting is advice, never a reason for a call to fail.
 */
const reporterOf = (context: Context): NetworkStatusReporter | null => {
  try {
    return context.hasService(API_NETWORK_STATUS) ? context.service<NetworkStatusReporter & Service>(API_NETWORK_STATUS) : null
  } catch {
    return null
  }
}

/** The transport-neutral report a caller's listener gets for one axios progress event. */
const progressOf = (listener: TransferProgressListener) => (event: AxiosProgressEvent): void => listener({
  loaded: event.loaded,
  bytes: event.bytes,
  ...(event.total != null ? { total: event.total } : {}),
  ...(event.progress != null ? { progress: event.progress } : {}),
  ...(event.rate != null ? { rate: event.rate } : {}),
  ...(event.estimated != null ? { estimated: event.estimated } : {}),
})

export const createApiService = (alias: string = DEFAULT_ALIAS): ApiClient => {
  const location = `api.service:${alias}`
  const client: ApiClient = createService<ApiClient>(alias, {
    handler: async (request, reply) => {
      if (request.canceled === true) {
        return
      }
      const context = assertContext<Config, Context>(client.ctx, location)
      const module = context.entrypoint<CommonEntrypoint>(request.alias)
      const route = module.route.route
      let path = module.path()
      const params = clientRouteHelper.extractParams(path)
      path = params.reduce((path, param) => {
        type Key = keyof typeof request.params
        if (request.params[param as Key] == null) {
          throw new SyntaxError(`No value for param ${param}`)
        }
        return path.replace(`:${param}`, `${request.params[param as Key]}`)
      }, path)

      const helper = makeSecurityHelper(context)

      // The entrypoint answers where it lives — host, port, base, protocol and whether the hop is
      // TLS — from its declaration and the service it names. A per-request host still overrides it.
      const url = helper.makeUrl(
        module.address(), path,
        { host: request.host, base: request.base, forceUnsecure: request.unsecure }
      )

      // A binary body (a Blob, bytes, a Node stream) travels as is, under the call's own content
      // type or the first one a streamed-body route accepts. A scalar JSON body (a string, a
      // number, a boolean) is serialized here, so the server parses back the value the caller
      // sent; objects and arrays are left to axios.
      const body = bodyUtils.isBinaryBody(request.body)
        ? bodyUtils.binaryBodyOf(request.body, request.headers, streamBodyOf(route)?.types[0])
        : bodyUtils.requestBodyOf(request.body, request.headers, route.method, module.filter?.body)
      const transformer: AxiosRequestTransformer | undefined = body.verbatim ? data => data : undefined
      const requestHeaders = body.contentType != null
        ? { ...request.headers, 'content-type': body.contentType }
        : request.headers

      // Built once: a retry re-sends this very request, byte for byte. That is what keeps a signed
      // request valid — its nonce is claimed only once the receiver authorizes it, so the one safe
      // resend of a provably unsent request is the identical one, never a fresh `call()`.
      const config: AxiosRequestConfig = {
        url, method: route.method,
        params: request.query,
        data: body.data,
        headers: requestHeaders,
        transformRequest: transformer,
        // Bytes read as text lose what is no text: a route that declares its answer binary gets them whole.
        ...(isBinaryAnswer(route) ? { responseType: 'arraybuffer', transformResponse: responseUtils.answerOfBytes } : {}),
        validateStatus: () => true,
        // Per-request timeout (ms); axios aborts the request and rejects on expiry.
        // Omitted/0 = no timeout (axios default), preserving existing callers.
        timeout: request.timeout,
        // Abort signal (e.g. a caller's timeout AbortController) — aborts in-flight.
        signal: request.signal,
        ...(request.onUploadProgress != null ? { onUploadProgress: progressOf(request.onUploadProgress) } : {}),
        ...(request.onDownloadProgress != null ? { onDownloadProgress: progressOf(request.onDownloadProgress) } : {}),
        // Raw bytes are streamed, never held for a redirect: the redirect follower Node's adapter
        // uses otherwise keeps a copy of the whole body in memory to replay it.
        ...(body.binary === true ? { maxRedirects: 0 } : {}),
      }

      const method = (route.method ?? RouteMethod.GET).toUpperCase()
      const plan = apiRetryHelper.policyOf(context, request, method, request.body)
      const reporter = plan.silent ? null : reporterOf(context)
      const report = (deliver: (reporter: NetworkStatusReporter) => void): void => {
        if (reporter == null) {
          return
        }
        try {
          deliver(reporter)
        } catch (error) {
          log.debug('Network status report failed', { alias: request.alias, error })
        }
      }

      /** Wait out the backoff of a failure the plan repeats; `false` when it does not repeat. */
      const retried = async (verdict: RetryClassification, attempt: number): Promise<boolean> => {
        if (!apiRetryHelper.shouldRetry(plan, verdict, attempt)) {
          return false
        }
        const delay = apiRetryHelper.delayOf(plan.policy!, attempt)
        const line = { method, path, code: verdict.code, attempt: attempt + 1, delay: Math.round(delay) }
        if (context.cfg.type === AppType.Backend && logThrottle(`api:retry:${request.alias}`, RETRY_LOG_THROTTLE_MS)) {
          log.warn('Request retried', line)
        } else {
          log.debug('Request retried', line)
        }
        if (verdict.reportable) {
          report(reporter => reporter.reportRetry(apiRetryHelper.failureOf(request.alias, verdict)))
        }
        await apiRetryHelper.sleep(delay, request.signal)

        return true
      }

      /**
       * The last attempt's verdict reaches the network status: any answer as an answer (the
       * connection works); a failed connection as a skipped poll, spent retries or a failure the
       * rules did not repeat; a timeout as nothing — the caller's deadline is its own verdict.
       */
      const conclude = (verdict: RetryClassification, attempt: number): void => {
        const spent = verdict.transient && plan.retries > 0 && attempt >= plan.retries
        if (spent) {
          log.warn('Request failed after retries', { method, path, code: verdict.code, attempts: attempt + 1 })
        }
        if (verdict.reason === 'answer') {
          report(reporter => reporter.reportAnswer(request.alias))
          return
        }
        if (!verdict.reportable) {
          return
        }
        const failure = apiRetryHelper.failureOf(request.alias, verdict)
        report(plan.poll ? reporter => reporter.reportPollFailure(failure)
          : spent ? reporter => reporter.reportExhausted(failure)
            : reporter => reporter.reportFailure(failure))
      }

      // Read afresh on every pass: a caller's `cancel()` may land during a backoff.
      const canceled = (): boolean => request.canceled === true
      let attempt = 0
      let response: AxiosResponse
      for (;;) {
        if (canceled()) {
          return
        }
        let answer: AxiosResponse
        try {
          answer = await axios.request(config)
        } catch (error) {
          const verdict = apiRetryHelper.classify(error)
          // A caller's abort, a navigation's abort, and anything that is not a lost connection stay
          // the transport's own errors, unwrapped and unreported.
          if (verdict.reason === 'canceled' || verdict.reason === 'unknown') {
            throw error
          }
          if (await retried(verdict, attempt)) {
            attempt++
            continue
          }
          conclude(verdict, attempt)
          const failure = new ApiNetworkError(verdict.code)
          failure.cause = error
          failure.attempts = attempt + 1
          failure.skipped = plan.poll
          throw failure
        }
        // An answer is final: whatever its status, a server sent it.
        conclude(apiRetryHelper.classify(answer), attempt)
        response = answer
        break
      }

      // @TODO Move somewhere else - desirably into auth package via some middleware
      const headers = response.headers as AxiosHeaders
      const sessionAuth = sessionAuthOf(context)
      if (headers.has(TOKEN_UPDATE) && sessionAuth != null) {
        const update = headers.get(TOKEN_UPDATE) as string
        await sessionAuth.update(update == null || update === '' ? undefined : update)
      } else if (
        response.status === UNAUTHORIZED_ERROR
        && presented(request.headers)
        && sessionAuth != null
      ) {
        /**
         * A session the server has refused is not a session, and keeping it is worse than having
         * none: the application goes on rendering its signed-in tree over a credential that fails
         * every call it makes, and nothing on the client ever asks again — `authenticated()` reads
         * storage and decodes an envelope, it does not consult the server. What that leaves is an
         * app that looks signed in, works at nothing, and offers "Log out" where the control that
         * would fix it should be.
         *
         * Narrow on purpose. Only a request that actually PRESENTED this context's bearer counts,
         * so a 401 from an authentication attempt — bad code, wrong password, an expired challenge
         * — never clears the session of whoever is already signed in.
         */
        await sessionAuth.update(undefined)
      }

      responseUtils.processResponse(response, reply)
      if (reply.error instanceof ApiUnavailableError) {
        reply.error.attempts = attempt + 1
        reply.error.skipped = plan.poll
      }

      return [reply.error ?? reply.value, reply.outcome] as any
    }
  }, service => async () => {
    service.initialized = true
  })

  return client
}

export const appendApiClient = <C extends Config, T extends Context<C>>(ctx: T, alias: string = DEFAULT_ALIAS): T => {
  const service = createApiService(alias)

  ctx.registerService(service)

  if (ctx.cfg.webService == null) {
    ctx.cfg.webService = alias
  }

  return ctx
}
