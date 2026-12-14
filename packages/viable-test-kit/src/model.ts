import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { logger } from '@owlmeans/log'
import { FakeModelScriptError } from './errors.js'
import { makeModelAnswerHelper } from './model/answer.js'
import { createScriptedAssertion } from './model/assertion.js'
import {
  FAKE_MODEL_BASE_PATH, FAKE_MODEL_BODY_LIMIT, FAKE_MODEL_CALL_LIMIT, FAKE_MODEL_COMPLETIONS_SUFFIX,
  FAKE_MODEL_CONTROL_PATH, FAKE_MODEL_HOST, FAKE_MODEL_ID, FAKE_MODEL_MODELS_SUFFIX, FAKE_MODEL_UNSCRIPTED,
} from './model/consts.js'
import { scriptFixtureHelper } from './model/fixture.js'
import { createSchemaCheckHelper } from './model/schema.js'
import { makeModelScript } from './model/script.js'
import type { FakeModelCall, FakeModelResetOptions, FakeModelServer, FakeModelServerOptions } from './model/types.js'
import type { ModelAnswer, ModelRefused } from './model/types.local.js'
import { createModelWireHelper } from './model/wire.js'

const log = logger('viable-test-kit:model')

/**
 * Serve a scripted model on the generic chat-completions wire (tools, JSON-schema output, streamed or
 * not) plus its control API at `/__viable/{script,calls,reset}`. Resolves once it listens.
 */
export const startFakeModel = async (opts: FakeModelServerOptions = {}): Promise<FakeModelServer> => {
  const host = opts.host ?? FAKE_MODEL_HOST
  const wire = createModelWireHelper()
  const script = makeModelScript(wire)
  const answers = makeModelAnswerHelper(createSchemaCheckHelper())
  const assertion = createScriptedAssertion()
  let calls: FakeModelCall[] = []
  let counter = 0
  let refused = new Map<string, number>()
  let stopped = false

  const record = (call: FakeModelCall): void => {
    calls.push(call)
    if (calls.length > FAKE_MODEL_CALL_LIMIT) calls = calls.slice(-FAKE_MODEL_CALL_LIMIT)
  }

  const reset = (opts?: FakeModelResetOptions): void => {
    script.reset(opts)
    calls = []
    refused = new Map()
  }

  const readBody = async (req: IncomingMessage): Promise<string> => await new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > FAKE_MODEL_BODY_LIMIT) {
        reject(new Error('request body too large'))
        req.destroy()

        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => { resolve(Buffer.concat(chunks).toString('utf8')) })
    req.on('error', reject)
  })

  const send = (res: ServerResponse, status: number, body: object): void => {
    const text = JSON.stringify(body)
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) })
    res.end(text)
  }

  const authorized = (req: IncomingMessage): boolean =>
    opts.key == null || req.headers.authorization === `Bearer ${opts.key}`

  const completion = async (req: IncomingMessage, res: ServerResponse, path: string): Promise<void> => {
    const index = counter++
    const at = new Date().toISOString()
    const parsed = wire.parse(await readBody(req))
    if ('refusal' in parsed) {
      record({
        index, at, path, stream: false, tools: [], messages: [], summary: '(not a chat-completions request)',
        status: parsed.status, refusal: parsed.refusal, error: parsed.message,
      })
      send(res, parsed.status, wire.error(parsed))

      return
    }
    const request = parsed
    const schema = wire.schemaOf(request)
    const summary = wire.summary(request)
    const base: FakeModelCall = {
      index,
      at,
      path,
      ...(request.model != null ? { model: request.model } : {}),
      stream: request.stream,
      ...(schema != null ? { schema } : {}),
      tools: request.tools.map(tool => tool.name),
      ...(request.toolChoice != null ? { toolChoice: request.toolChoice } : {}),
      messages: request.messages,
      summary,
      status: 200,
    }
    const match = authorized(req) ? script.match(request) : null
    const outcome: ModelAnswer | ModelRefused = !authorized(req)
      ? { refusal: 'unauthorized', status: 401, message: 'fake model: wrong or missing key', type: 'invalid_api_key' }
      : match == null
        ? { refusal: 'unscripted', status: 500, message: `${FAKE_MODEL_UNSCRIPTED}: ${summary}`, type: 'fake_model_unscripted' }
        : answers.answer(request, match, index)
    if ('refusal' in outcome) {
      const first = refused.get(request.fingerprint)
      if (first == null) refused.set(request.fingerprint, index)
      record({
        ...base,
        ...(match != null ? { entry: match.index } : {}),
        status: outcome.status,
        refusal: outcome.refusal,
        error: outcome.message,
        ...(first != null ? { retryOf: first } : {}),
      })
      log.debug('Fake model refused a call', { index, refusal: outcome.refusal })
      send(res, outcome.status, wire.error(outcome))

      return
    }
    record({ ...base, ...(match != null ? { entry: match.index } : {}) })
    const id = `chatcmpl-fake-${index}`
    if (request.stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
      res.end(wire.stream(request, outcome, id))

      return
    }
    send(res, 200, wire.completion(request, outcome, id))
  }

  const control = async (req: IncomingMessage, res: ServerResponse, action: string): Promise<void> => {
    if (!authorized(req)) {
      send(res, 401, { error: { message: 'fake model: wrong or missing key' } })

      return
    }
    if (action === 'calls' && req.method === 'GET') {
      send(res, 200, { calls })

      return
    }
    if (req.method !== 'POST' || (action !== 'script' && action !== 'reset')) {
      send(res, 404, { error: { message: `fake model: no control action ${req.method ?? ''} ${action}` } })

      return
    }
    const raw = await readBody(req)
    let body: unknown = {}
    try {
      body = raw.trim() === '' ? {} : JSON.parse(raw)
    } catch {
      send(res, 400, { error: { message: 'the control body is not JSON' } })

      return
    }
    if (action === 'reset') {
      reset({ test: (body as FakeModelResetOptions | null)?.test === true })
      send(res, 200, { ok: true })

      return
    }
    try {
      script.add((Array.isArray(body) ? body : (body as { entries?: unknown } | null)?.entries) as never)
    } catch (error) {
      send(res, 400, { error: { message: error instanceof Error ? error.message : String(error) } })

      return
    }
    send(res, 200, { ok: true })
  }

  const route = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const path = new URL(req.url ?? '/', 'http://fake-model').pathname
    if (path.startsWith(`${FAKE_MODEL_CONTROL_PATH}/`)) {
      await control(req, res, path.slice(FAKE_MODEL_CONTROL_PATH.length + 1))

      return
    }
    if (req.method === 'POST' && path.endsWith(FAKE_MODEL_COMPLETIONS_SUFFIX)) {
      await completion(req, res, path)

      return
    }
    if (req.method === 'GET' && path.endsWith(FAKE_MODEL_MODELS_SUFFIX)) {
      send(res, 200, { object: 'list', data: [{ id: FAKE_MODEL_ID, object: 'model', created: 0, owned_by: 'viable-test-kit' }] })

      return
    }
    const message = `fake model: ${req.method ?? 'GET'} ${path} is not served — only chat completions`
    record({
      index: counter++, at: new Date().toISOString(), path, stream: false, tools: [], messages: [],
      summary: `${req.method ?? 'GET'} ${path}`, status: 404, refusal: 'unsupported', error: message,
    })
    send(res, 404, { error: { message, type: 'not_found', code: 'unsupported', param: null } })
  }

  const server = createServer((req, res) => {
    route(req, res).catch(error => {
      log.warn('Fake model failed to answer a request', error)
      if (!res.headersSent) send(res, 500, { error: { message: 'fake model: internal error' } })
      else res.end()
    })
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(opts.port ?? 0, host, () => {
      server.off('error', reject)
      resolve()
    })
  })
  const port = (server.address() as AddressInfo).port
  const urlHost = host === '0.0.0.0' || host === '::' ? FAKE_MODEL_HOST : host.includes(':') ? `[${host}]` : host

  const stop: FakeModelServer['stop'] = async () => {
    if (stopped) return
    stopped = true
    await new Promise<void>(resolve => {
      server.close(() => { resolve() })
      ;(server as { closeAllConnections?: () => void }).closeAllConnections?.()
    })
  }

  return {
    url: `http://${urlHost}:${port}${FAKE_MODEL_BASE_PATH}`,
    ...(opts.key != null ? { key: opts.key } : {}),
    scripted: true,
    port,
    script: async entries => {
      if (!Array.isArray(entries)) throw new FakeModelScriptError('a script is a list of entries')
      script.add(entries)
    },
    load: async path => { script.add(await scriptFixtureHelper.read(path)) },
    calls: async () => [...calls],
    unscripted: async () => assertion.unscripted(calls),
    reset: async opts => { reset(opts) },
    assertScripted: async () => { assertion.assert(calls) },
    stop,
  }
}
