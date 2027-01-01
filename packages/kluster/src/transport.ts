import { HttpMethod, Observable, ResponseContext } from '@kubernetes/client-node'
import type { ApiConstructor, Configuration, HttpLibrary, RequestContext } from '@kubernetes/client-node'
import { logger } from '@owlmeans/log'
import { KlusterAnswerLost } from './errors.js'
import { KLUSTER_ANSWER_MS, KLUSTER_OPEN_FLAGS, KLUSTER_READS } from './transport/consts.js'
import type { KlusterTransport, KlusterTransportOptions } from './transport/types.js'

const log = logger('kluster')

export const createKlusterTransport = (options: KlusterTransportOptions = {}): KlusterTransport => {
  const answerMs = options.answerMs ?? KLUSTER_ANSWER_MS
  const reads = options.reads ?? KLUSTER_READS

  const staysOpen = (url: URL): boolean => KLUSTER_OPEN_FLAGS.some(flag => url.searchParams.get(flag) === 'true')

  /** The whole answer, its body read: one that stops half-way is as lost as one that never began. */
  const answerOf = async (http: HttpLibrary, request: RequestContext): Promise<ResponseContext> => {
    const response = await http.send(request).toPromise()
    const text = await response.body.text()

    return new ResponseContext(response.httpStatusCode, response.headers, {
      text: async () => text, binary: async () => Buffer.from(text), stream: () => new Response(text).body,
    })
  }

  // Raced, not only aborted: a request whose connection is gone may never hear of its own abort.
  const within = async (http: HttpLibrary, request: RequestContext, path: string): Promise<ResponseContext> => {
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const lost = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new KlusterAnswerLost(request.getHttpMethod(), path, answerMs))
        abort.abort()
      }, answerMs)
    })
    request.setSignal(abort.signal)
    const answer = answerOf(http, request)
    answer.catch(() => undefined)
    try {
      return await Promise.race([answer, lost])
    } finally {
      clearTimeout(timer)
    }
  }

  const ask = async (http: HttpLibrary, request: RequestContext, path: string): Promise<ResponseContext> => {
    const attempts = request.getHttpMethod() === HttpMethod.GET ? reads : 1
    for (let attempt = 1; ; attempt++) {
      try {
        return await within(http, request, path)
      } catch (error) {
        if (!(error instanceof KlusterAnswerLost)) throw error
        log.warn('Kubernetes left a request without an answer', { method: error.method, path, attempt, attempts })
        if (attempt >= attempts) throw error
      }
    }
  }

  const bound = (http: HttpLibrary): HttpLibrary => ({
    send: request => {
      const url = new URL(request.getUrl())

      return staysOpen(url) ? http.send(request) : new Observable(ask(http, request, url.pathname))
    },
  })

  const bind: KlusterTransport['bind'] = config => {
    const make = config.makeApiClient.bind(config)
    config.makeApiClient = <T extends object>(type: ApiConstructor<T>): T => {
      // The library builds the settings itself (server, authentication, headers); only what sends is replaced.
      let settings: Configuration | undefined
      make(class { constructor(built: Configuration) { settings = built } } as unknown as ApiConstructor<never>)

      return new type({ ...settings!, httpApi: bound(settings!.httpApi) })
    }

    return config
  }

  return { bind }
}

export const klusterTransport = createKlusterTransport()
