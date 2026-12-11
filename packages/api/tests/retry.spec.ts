import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import axios, { AxiosError, AxiosHeaders, CanceledError } from 'axios'
import type { AxiosRequestConfig, AxiosResponse } from 'axios'
import { provideResponse, type AbstractRequest } from '@owlmeans/entrypoint'
import { RouteMethod } from '@owlmeans/route'
import { AppType } from '@owlmeans/context'
import { BED255_AUTH_SCHEME } from '@owlmeans/auth-common'
import { ResilientError } from '@owlmeans/error'
import { addLogPlugin, memoryPlugin } from '@owlmeans/log'
import { i18nHelper } from '@owlmeans/i18n'
import {
  API_NETWORK_STATUS, ApiNetworkError, ApiStatusError, ApiUnavailableError, BROWSER_RETRY_POLICY, INCIDENT_ID_HEADER,
  SERVER_RETRY_POLICY, ServerCrashedError, apiRetryHelper, apiStatusHelper, appendApiRetry, createApiService,
} from '../src/index.js'
import type { NetworkFailure, NetworkStatusReporter, RetryPolicy } from '../src/index.js'
import * as statusModule from '../src/status/index.js'

const INCIDENT = '6f1c1a52-8a0e-4f5e-9a7c-1f2d3e4c5b6a'

/** The browser policy with delays a test can afford. */
const FAST: RetryPolicy = { ...BROWSER_RETRY_POLICY, minDelay: 1, maxDelay: 4 }
const FAST_SERVER: RetryPolicy = { ...SERVER_RETRY_POLICY, minDelay: 1, maxDelay: 4 }

type Step = Error | { status: number, data?: unknown, headers?: Record<string, string> }

const response = (status: number, data: unknown = '', headers: Record<string, string> = {}): AxiosResponse => ({
  status, statusText: '', data, headers: new AxiosHeaders(headers), config: { url: '/spec' } as never,
})

const networkError = (code: string, message: string = code): AxiosError =>
  new AxiosError(message, code, { url: '/spec' } as never, {})

/** What a reporter heard, in order. */
const recorder = () => {
  const calls: Array<[string, NetworkFailure | string]> = []
  const reporter: NetworkStatusReporter = {
    reportRetry: failure => { calls.push(['retry', failure]) },
    reportFailure: failure => { calls.push(['failure', failure]) },
    reportExhausted: failure => { calls.push(['exhausted', failure]) },
    reportPollFailure: failure => { calls.push(['poll', failure]) },
    reportAnswer: alias => { calls.push(['answer', alias]) },
  }
  return { reporter, calls, kinds: () => calls.map(([kind]) => kind) }
}

interface CallSetup {
  policy?: RetryPolicy | false
  method?: RouteMethod
  reporter?: NetworkStatusReporter
  type?: AppType
  request?: Partial<AbstractRequest>
}

const original = axios.request
let sent: AxiosRequestConfig[] = []

/** Answer the client's sends with `steps` in turn — the axios boundary, nothing else stubbed. */
const script = (...steps: Step[]): void => {
  sent = []
  axios.request = (async (config: AxiosRequestConfig) => {
    sent.push(config)
    const step = steps[Math.min(sent.length - 1, steps.length - 1)]
    if (step instanceof Error) throw step
    return response(step.status, step.data, step.headers)
  }) as typeof axios.request
}

afterEach(() => { axios.request = original })

const quiet = { error: console.error, warn: console.warn, debug: console.debug, info: console.info }
beforeAll(() => { console.error = () => {}; console.warn = () => {}; console.debug = () => {}; console.info = () => {} })
afterAll(() => Object.assign(console, quiet))

/** One call through a real `createApiService` handler over a minimal context. */
const call = async (setup: CallSetup = {}): Promise<{ value?: unknown, error?: unknown }> => {
  const client = createApiService('retry-client')
  const reporter = setup.reporter
  client.ctx = {
    cfg: {
      service: 'api-tests', type: setup.type ?? AppType.Frontend, security: { unsecure: true }, services: {},
      ...(setup.policy !== undefined ? { http: { retry: setup.policy } } : {}),
    },
    entrypoint: () => ({
      alias: 'spec',
      route: { route: { method: setup.method ?? RouteMethod.GET } },
      path: () => '/spec',
      address: () => ({ host: '127.0.0.1', port: 9, secure: false }),
    }),
    hasService: (alias: string) => alias === API_NETWORK_STATUS && reporter != null,
    service: () => reporter,
  } as never
  const reply = provideResponse<unknown>()
  const request = {
    alias: 'spec', params: {}, query: { secret: 'q' }, headers: {}, path: '/spec', ...setup.request,
  } as AbstractRequest
  try {
    await client.handler(request, reply)
  } catch (error) {
    return { error }
  }
  return { value: reply.value, error: reply.error }
}

describe('classify — the rules table', () => {
  test('a dropped connection: transient, maybe applied; a timeout is the caller\'s verdict, never transient', () => {
    for (const code of ['ERR_NETWORK', 'ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET', 'ConnectionClosed']) {
      expect(apiRetryHelper.classify(networkError(code))).toMatchObject({ transient: true, unsent: false, reportable: true, reason: 'network', code })
    }
    expect(apiRetryHelper.classify(networkError('ECONNABORTED', 'timeout of 50ms exceeded')))
      .toMatchObject({ transient: false, unsent: false, reportable: false, reason: 'timeout', code: 'ECONNABORTED' })
    expect(apiRetryHelper.classify(networkError('ETIMEDOUT'))).toMatchObject({ transient: false, reportable: false, reason: 'timeout' })
  })

  test('provably unsent: any method; the code is read along the cause chain', () => {
    for (const code of ['ECONNREFUSED', 'ConnectionRefused', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']) {
      expect(apiRetryHelper.classify(networkError(code))).toMatchObject({ transient: true, unsent: true, reportable: true })
    }
    const wrapped = Object.assign(new Error('fetch failed'), { cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) })
    expect(apiRetryHelper.classify(wrapped)).toMatchObject({ transient: true, unsent: true, code: 'ECONNREFUSED' })
  })

  test('every answer is final — the infrastructure\'s 408/429/502/503/504 included, Retry-After or not', () => {
    for (const status of [200, 408, 429, 500, 502, 503, 504, 404]) {
      expect(apiRetryHelper.classify(response(status, '<html>Bad Gateway</html>')))
        .toMatchObject({ transient: false, unsent: false, reportable: false, reason: 'answer', status })
    }
    expect(apiRetryHelper.classify(response(429, 'Too Many Requests', { 'Retry-After': '1' })).transient).toBe(false)
    expect(apiRetryHelper.classify(response(503, '', { 'Retry-After': '60' })).transient).toBe(false)
  })

  test('a caller\'s abort, a navigation abort, an unresolvable name and a non-transport error are never transient', () => {
    expect(apiRetryHelper.classify(new CanceledError())).toMatchObject({ transient: false, reason: 'canceled' })
    expect(apiRetryHelper.classify(networkError('ECONNABORTED', 'Request aborted'))).toMatchObject({ transient: false, reason: 'canceled' })
    expect(apiRetryHelper.classify(networkError('ENOTFOUND'))).toMatchObject({ transient: false, reportable: true, reason: 'network' })
    expect(apiRetryHelper.classify(new SyntaxError('x'))).toMatchObject({ transient: false, reason: 'unknown' })
  })
})

describe('the plan of a request', () => {
  const plan = (request: Partial<AbstractRequest> = {}, method = 'GET', body?: unknown, retry: RetryPolicy | false | undefined = FAST) =>
    apiRetryHelper.policyOf({ cfg: { http: { retry } } } as never, { headers: {}, ...request }, method, body)

  test('the method rule: a dropped connection repeats a safe call only; an unsent one repeats any', () => {
    const lost = apiRetryHelper.classify(networkError('ERR_NETWORK'))
    const refused = apiRetryHelper.classify(networkError('ECONNREFUSED'))
    const gateway = apiRetryHelper.classify(response(502, 'Bad Gateway'))
    for (const method of ['GET', 'HEAD', 'OPTIONS']) {
      expect(apiRetryHelper.shouldRetry(plan({}, method), lost, 0)).toBe(true)
      expect(apiRetryHelper.shouldRetry(plan({}, method), gateway, 0)).toBe(false)
    }
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      expect(apiRetryHelper.shouldRetry(plan({}, method), lost, 0)).toBe(false)
      expect(apiRetryHelper.shouldRetry(plan({}, method), gateway, 0)).toBe(false)
      expect(apiRetryHelper.shouldRetry(plan({}, method), refused, 0)).toBe(true)
    }
    expect(apiRetryHelper.shouldRetry(plan({ retry: true }, 'POST'), lost, 0)).toBe(true)
    expect(apiRetryHelper.shouldRetry(plan({ retry: { idempotent: true } }, 'POST'), lost, 0)).toBe(true)
    expect(apiRetryHelper.shouldRetry(plan({ retry: true }, 'POST'), gateway, 0)).toBe(false)
  })

  test('the override comes first: false, a poll, a count; then cfg.http.retry; else nothing', () => {
    expect(plan({ retry: false })).toMatchObject({ policy: null, retries: 0, silent: true })
    expect(plan({ poll: true })).toMatchObject({ retries: 0, poll: true, silent: false })
    expect(plan({ retry: { retries: 1 } }).retries).toBe(1)
    expect(plan().retries).toBe(3)
    expect(plan({}, 'GET', undefined, false)).toMatchObject({ policy: null, retries: 0 })
    expect(apiRetryHelper.policyOf({ cfg: {} } as never, { headers: {} }, 'GET')).toMatchObject({ policy: null, retries: 0 })
  })

  test('a binary or streamed body is never repeated; a signed request only when unsent', () => {
    expect(plan({}, 'PUT', new Uint8Array([1, 2])).retries).toBe(0)
    expect(plan({}, 'PUT', new Blob(['x'])).retries).toBe(0)
    const signed = plan({ headers: { authorization: `${BED255_AUTH_SCHEME} Credential=svc` } })
    expect(signed.unsentOnly).toBe(true)
    expect(apiRetryHelper.shouldRetry(signed, apiRetryHelper.classify(networkError('ERR_NETWORK')), 0)).toBe(false)
    expect(apiRetryHelper.shouldRetry(signed, apiRetryHelper.classify(networkError('ECONNREFUSED')), 0)).toBe(true)
  })

  test('the server policy never repeats a dropped connection, a timeout, an answer or ENOTFOUND', () => {
    const server = plan({}, 'GET', undefined, SERVER_RETRY_POLICY)
    for (const outcome of [
      networkError('ECONNABORTED', 'timeout of 100ms exceeded'), networkError('ETIMEDOUT'), networkError('ECONNRESET'),
      networkError('ENOTFOUND'), response(408, ''), response(429, ''), response(502, ''), response(503, ''), response(504, ''),
    ]) {
      expect(apiRetryHelper.shouldRetry(server, apiRetryHelper.classify(outcome), 0)).toBe(false)
    }
    expect(apiRetryHelper.shouldRetry(server, apiRetryHelper.classify(networkError('ECONNREFUSED')), 1)).toBe(true)
    expect(apiRetryHelper.shouldRetry(server, apiRetryHelper.classify(networkError('ECONNREFUSED')), 2)).toBe(false)
  })
})

describe('backoff', () => {
  test('delays stay within ±jitter of the truncated exponential, under the cap', () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const base = Math.min(BROWSER_RETRY_POLICY.maxDelay, BROWSER_RETRY_POLICY.minDelay * 2 ** attempt)
      for (let sample = 0; sample < 100; sample++) {
        const delay = apiRetryHelper.delayOf(BROWSER_RETRY_POLICY, attempt)
        expect(delay).toBeGreaterThanOrEqual(base * 0.8)
        expect(delay).toBeLessThanOrEqual(Math.min(base * 1.2, BROWSER_RETRY_POLICY.maxDelay))
      }
    }
  })

  test('the signal cuts a sleep short with a CanceledError', async () => {
    const controller = new AbortController()
    const started = Date.now()
    setTimeout(() => controller.abort(), 10)
    const error = await apiRetryHelper.sleep(10_000, controller.signal).catch(e => e)
    expect(axios.isCancel(error)).toBe(true)
    expect(Date.now() - started).toBeLessThan(1_000)
  })
})

describe('the loop — browser policy', () => {
  test('lost answers, then an answer: three sends, the reporter hears retry, retry, answer', async () => {
    const heard = recorder()
    script(networkError('ERR_NETWORK', 'Network Error'), networkError('ERR_NETWORK', 'Network Error'), { status: 200, data: { ok: 1 } })
    const { value, error } = await call({ policy: FAST, reporter: heard.reporter })
    expect(error).toBeUndefined()
    expect(value).toEqual({ ok: 1 })
    expect(sent).toHaveLength(3)
    expect(heard.kinds()).toEqual(['retry', 'retry', 'answer'])
    expect(heard.calls[0][1]).toEqual({ alias: 'spec', reason: 'network', code: 'ERR_NETWORK' })
    // The identical request each time.
    expect(sent[1]).toBe(sent[0])
  })

  test('a gateway answer is final: one send, an ApiUnavailableError, reported as an answer', async () => {
    const heard = recorder()
    script({ status: 503, data: 'Service Unavailable' }, { status: 200, data: 'ok' })
    const { error } = await call({ policy: FAST, reporter: heard.reporter })
    expect(error).toBeInstanceOf(ApiUnavailableError)
    expect(sent).toHaveLength(1)
    expect(heard.kinds()).toEqual(['answer'])
  })

  test('every attempt lost: four sends, a typed ApiNetworkError, the reporter hears exhausted', async () => {
    const heard = recorder()
    const memory = memoryPlugin('retry-spec')
    const remove = addLogPlugin(memory)
    script(networkError('ERR_NETWORK', 'Network Error'))
    const { error } = await call({ policy: FAST, reporter: heard.reporter })
    remove()
    expect(sent).toHaveLength(4)
    expect(error).toBeInstanceOf(ApiNetworkError)
    const failure = error as ApiNetworkError
    expect(failure.message).toBe('api:network:ERR_NETWORK')
    expect(failure.code).toBe('ERR_NETWORK')
    expect(failure.attempts).toBe(4)
    expect(failure.skipped).toBe(false)
    expect((failure.cause as AxiosError).message).toBe('Network Error')
    expect(heard.kinds()).toEqual(['retry', 'retry', 'retry', 'exhausted'])
    const spent = memory.records.find(record => record.message === 'Request failed after retries')
    expect(spent?.level).toBe('warn')
    expect(spent?.data).toMatchObject({ method: 'GET', path: '/spec', code: 'ERR_NETWORK', attempts: 4 })
    expect(JSON.stringify(memory.records)).not.toContain('secret')
  })

  test('a POST, PUT or DELETE that may have been applied is sent once and reported as a failure', async () => {
    for (const method of [RouteMethod.POST, RouteMethod.PUT, RouteMethod.DELETE]) {
      const heard = recorder()
      script(networkError('ERR_NETWORK', 'Network Error'))
      const { error } = await call({ policy: FAST, method, reporter: heard.reporter, request: { body: { a: 1 } } })
      expect(sent).toHaveLength(1)
      expect(error).toBeInstanceOf(ApiNetworkError)
      expect(heard.kinds()).toEqual(['failure'])
    }
  })

  test('a refused POST is repeated: it never reached the server', async () => {
    script(networkError('ECONNREFUSED'), networkError('ECONNREFUSED'), { status: 201, data: { id: 'x' } })
    expect((await call({ policy: FAST, method: RouteMethod.POST, request: { body: {} } })).value).toEqual({ id: 'x' })
    expect(sent).toHaveLength(3)
  })

  test('a signed request is repeated only when it was provably unsent, and then unchanged', async () => {
    const authorization = `${BED255_AUTH_SCHEME} Credential=svc Signature=abc`
    script(networkError('ECONNRESET', 'socket hang up'))
    expect((await call({ policy: FAST, request: { headers: { authorization } } })).error).toBeInstanceOf(ApiNetworkError)
    expect(sent).toHaveLength(1)

    script(networkError('ECONNREFUSED'), { status: 200, data: 'ok' })
    expect((await call({ policy: FAST, request: { headers: { authorization } } })).value).toBe('ok')
    expect(sent).toHaveLength(2)
    expect(sent[1]).toBe(sent[0])
    expect(sent[1].headers).toEqual({ authorization })
  })

  test('a poll makes one attempt, its error is marked skipped and reported as a skipped poll', async () => {
    const heard = recorder()
    script(networkError('ERR_NETWORK', 'Network Error'))
    const { error } = await call({ policy: FAST, reporter: heard.reporter, request: { poll: true } })
    expect(sent).toHaveLength(1)
    expect((error as ApiNetworkError).skipped).toBe(true)
    expect(heard.kinds()).toEqual(['poll'])

    // A gateway's answer to a poll: skipped too, but the connection works — an answer.
    script({ status: 503, data: '' })
    const unavailable = (await call({ policy: FAST, reporter: heard.reporter, request: { poll: true } })).error as ApiUnavailableError
    expect(sent).toHaveLength(1)
    expect(unavailable).toBeInstanceOf(ApiUnavailableError)
    expect(unavailable.skipped).toBe(true)
    expect(heard.kinds()).toEqual(['poll', 'answer'])
  })

  test('retry: false makes one attempt and reports nothing', async () => {
    const heard = recorder()
    script(networkError('ERR_NETWORK', 'Network Error'))
    expect((await call({ policy: FAST, reporter: heard.reporter, request: { retry: false } })).error).toBeInstanceOf(ApiNetworkError)
    script({ status: 200, data: 'ok' })
    await call({ policy: FAST, reporter: heard.reporter, request: { retry: false } })
    expect(heard.calls).toEqual([])
  })

  test('the caller\'s signal aborts the backoff with the raw CanceledError, unreported', async () => {
    const heard = recorder()
    const controller = new AbortController()
    script(networkError('ERR_NETWORK', 'Network Error'))
    setTimeout(() => controller.abort(), 20)
    const started = Date.now()
    const { error } = await call({ policy: { ...FAST, minDelay: 10_000, maxDelay: 10_000 }, reporter: heard.reporter, request: { signal: controller.signal } })
    expect(axios.isCancel(error)).toBe(true)
    expect(Date.now() - started).toBeLessThan(2_000)
    expect(sent).toHaveLength(1)
    expect(heard.kinds()).toEqual(['retry'])
  })

  test('a binary body is never repeated', async () => {
    script(networkError('ERR_NETWORK', 'Network Error'))
    expect((await call({ policy: FAST, method: RouteMethod.PUT, request: { body: new Uint8Array([1, 2, 3]) as never } })).error)
      .toBeInstanceOf(ApiNetworkError)
    expect(sent).toHaveLength(1)
  })

  test('a caller\'s abort and a navigation abort reject raw and unreported', async () => {
    const heard = recorder()
    script(new CanceledError())
    expect(axios.isCancel((await call({ policy: FAST, reporter: heard.reporter })).error)).toBe(true)
    const aborted = networkError('ECONNABORTED', 'Request aborted')
    script(aborted)
    expect((await call({ policy: FAST, reporter: heard.reporter })).error).toBe(aborted)
    expect(sent).toHaveLength(1)
    expect(heard.calls).toEqual([])
  })

  test('a timeout is sent once, keeps axios\'s ECONNABORTED code and reports nothing', async () => {
    const heard = recorder()
    script(networkError('ECONNABORTED', 'timeout of 10ms exceeded'))
    const { error } = await call({ policy: FAST, reporter: heard.reporter })
    expect(sent).toHaveLength(1)
    expect((error as ApiNetworkError).code).toBe('ECONNABORTED')
    expect((error as Error).message).toBe('api:network:ECONNABORTED')
    expect(heard.calls).toEqual([])
  })

  test('a throttle or maintenance answer is final, Retry-After or not', async () => {
    const heard = recorder()
    script({ status: 429, data: 'slow down', headers: { 'Retry-After': '0' } }, { status: 200, data: 'ok' })
    expect(apiStatusHelper.httpStatusOf((await call({ policy: FAST, reporter: heard.reporter })).error)).toBe(429)
    expect(sent).toHaveLength(1)
    script({ status: 503, data: '{"message":"maintenance"}', headers: { 'Retry-After': '60' } })
    expect((await call({ policy: FAST, reporter: heard.reporter })).error).toBeInstanceOf(ApiUnavailableError)
    expect(sent).toHaveLength(1)
    expect(heard.kinds()).toEqual(['answer', 'answer'])
  })

  test('the application\'s answer is final and reported as an answer', async () => {
    const heard = recorder()
    script({ status: 500, data: INCIDENT, headers: { [INCIDENT_ID_HEADER]: INCIDENT } })
    expect((await call({ policy: FAST, reporter: heard.reporter })).error).toBeInstanceOf(ServerCrashedError)
    expect(sent).toHaveLength(1)
    expect(heard.kinds()).toEqual(['answer'])
  })
})

describe('the loop — server policy and no policy', () => {
  test('a server repeats a refused connection, never a timeout', async () => {
    script(networkError('ECONNREFUSED'), { status: 200, data: 'ok' })
    expect((await call({ policy: FAST_SERVER, type: AppType.Backend, method: RouteMethod.POST, request: { body: {} } })).value).toBe('ok')
    expect(sent).toHaveLength(2)

    script(networkError('ECONNABORTED', 'timeout of 50ms exceeded'))
    expect((await call({ policy: FAST_SERVER, type: AppType.Backend })).error).toBeInstanceOf(ApiNetworkError)
    expect(sent).toHaveLength(1)

    script({ status: 503, data: '' })
    expect((await call({ policy: FAST_SERVER, type: AppType.Backend })).error).toBeInstanceOf(ApiUnavailableError)
    expect(sent).toHaveLength(1)
  })

  test('without a policy one attempt is made, as before — only the failure is typed now', async () => {
    script(networkError('ECONNABORTED', 'timeout of 50ms exceeded'))
    const { error } = await call()
    expect(sent).toHaveLength(1)
    expect((error as { code?: string }).code).toBe('ECONNABORTED')
    script({ status: 502, data: '' })
    expect((await call()).error).toBeInstanceOf(ApiStatusError)
    expect(sent).toHaveLength(1)
  })
})

describe('over a real socket', () => {
  test('a gateway 503 is final, and a refused port is retried, against Bun.serve', async () => {
    let hits = 0
    const server = Bun.serve({ port: 0, fetch: async () => (++hits < 2 ? new Response('busy', { status: 503 }) : Response.json({ ok: true })) })
    try {
      const client = createApiService('real-client')
      client.ctx = {
        cfg: { service: 'api-tests', security: { unsecure: true }, services: {}, http: { retry: FAST } },
        entrypoint: () => ({
          alias: 'real', route: { route: { method: RouteMethod.GET } }, path: () => '/real',
          address: () => ({ host: '127.0.0.1', port: server.port, secure: false }),
        }),
        hasService: () => false,
      } as never
      const reply = provideResponse<unknown>()
      await client.handler({ alias: 'real', params: {}, query: {}, headers: {}, path: '/real' } as AbstractRequest, reply)
      expect(reply.error).toBeInstanceOf(ApiUnavailableError)
      expect(hits).toBe(1)
    } finally {
      server.stop(true)
    }

    const client = createApiService('refused-client')
    client.ctx = {
      cfg: { service: 'api-tests', security: { unsecure: true }, services: {}, http: { retry: FAST } },
      entrypoint: () => ({
        alias: 'refused', route: { route: { method: RouteMethod.POST } }, path: () => '/refused',
        address: () => ({ host: '127.0.0.1', port: 1, secure: false }),
      }),
      hasService: () => false,
    } as never
    const request = { alias: 'refused', params: {}, query: {}, headers: {}, body: {}, path: '/refused' } as AbstractRequest
    const error: unknown = await Promise.resolve(client.handler(request, provideResponse<unknown>())).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiNetworkError)
    expect((error as ApiNetworkError).code).toBe('ECONNREFUSED')
    expect((error as ApiNetworkError).attempts).toBe(4)
  })
})

describe('typed failures', () => {
  test('ApiNetworkError keeps its code through a marshal and matches by message', () => {
    const back = ResilientError.ensure(ResilientError.marshal(new ApiNetworkError('ECONNREFUSED'))) as ApiNetworkError
    expect(back).toBeInstanceOf(ApiNetworkError)
    expect(back.code).toBe('ECONNREFUSED')
    expect(/\bECONNREFUSED\b/.test(back.message)).toBe(true)
    expect(apiStatusHelper.isTransient(back)).toBe(true)
  })

  test('ApiUnavailableError is a status error with the plain marker', () => {
    const error = new ApiUnavailableError(503)
    expect(error).toBeInstanceOf(ApiStatusError)
    expect(error.message).toBe('api:client:status:503')
    expect(apiStatusHelper.httpStatusOf(error)).toBe(503)
    expect(/api:client:status:50[234]\b/.test(error.message)).toBe(true)
    const back = ResilientError.ensure(ResilientError.marshal(error))
    expect(back).toBeInstanceOf(ApiUnavailableError)
    expect(apiStatusHelper.httpStatusOf(back)).toBe(503)
  })

  test('isTransient: connectivity only, structurally, from ./status too', () => {
    expect(statusModule.apiStatusHelper.isTransient(new ApiNetworkError('ERR_NETWORK'))).toBe(true)
    expect(statusModule.apiStatusHelper.isTransient({ type: 'ApiClientErrorStatusUnavailable', message: 'api:client:status:502' })).toBe(true)
    expect(statusModule.apiStatusHelper.isTransient(new Error('api:network:ECONNRESET'))).toBe(true)
    expect(statusModule.apiStatusHelper.isTransient(new ApiStatusError(503, INCIDENT))).toBe(false)
    expect(statusModule.apiStatusHelper.isTransient(new ServerCrashedError(INCIDENT))).toBe(false)
    expect(statusModule.apiStatusHelper.isTransient(new CanceledError())).toBe(false)
    expect(statusModule.apiStatusHelper.isTransient(null)).toBe(false)
  })

  test('the phrases are registered under the shared errors resource in every language', () => {
    for (const lng of ['en', 'pl', 'ru', 'be', 'uk', 'es', 'de', 'fr']) {
      const merged = (i18nHelper.resolveI18nResource(lng, 'errors', 'lib') ?? {}) as Record<string, unknown>
      expect(typeof merged.ApiNetworkError).toBe('string')
      expect(typeof merged.ApiClientErrorStatusUnavailable).toBe('string')
    }
  })
})

describe('appendApiRetry', () => {
  test('installs the policy only when the config names none', () => {
    const fresh = appendApiRetry({ cfg: { http: { notice: true } } } as never, BROWSER_RETRY_POLICY) as { cfg: { http: Record<string, unknown> } }
    expect(fresh.cfg.http).toEqual({ notice: true, retry: BROWSER_RETRY_POLICY })
    const off = appendApiRetry({ cfg: { http: { retry: false } } } as never, BROWSER_RETRY_POLICY) as { cfg: { http: Record<string, unknown> } }
    expect(off.cfg.http.retry).toBe(false)
    const own = appendApiRetry({ cfg: { http: { retry: FAST } } } as never, BROWSER_RETRY_POLICY) as { cfg: { http: Record<string, unknown> } }
    expect(own.cfg.http.retry).toBe(FAST)
  })
})
