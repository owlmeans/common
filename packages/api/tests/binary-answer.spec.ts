import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { provideResponse, type AbstractRequest } from '@owlmeans/entrypoint'
import { ResilientError } from '@owlmeans/error'
import { RecordExists } from '@owlmeans/resource'
import { binaryAnswer, isBinaryAnswer, RouteMethod, RouteProtocols, streamBody, streamBodyOf } from '@owlmeans/route'
import { ServerCrashedError } from '../src/index.js'
import { createApiService } from '../src/service.js'

/** Every byte there is, none of it text as a whole. */
const BYTES = Uint8Array.from({ length: 1024 }, (_, at) => at % 256)
const INCIDENT = '6f1c1a52-8a0e-4f5e-9a7c-1f2d3e4c5b6a'

describe('a route whose answer is declared binary', () => {
  let server: ReturnType<typeof Bun.serve>

  beforeAll(() => {
    server = Bun.serve({
      port: 0, hostname: '127.0.0.1',
      fetch: request => {
        switch (new URL(request.url).pathname) {
          case '/bytes': return new Response(BYTES, { headers: { 'content-type': 'application/octet-stream' } })
          case '/empty': return new Response(new Uint8Array(0))
          case '/refused': return new Response(ResilientError.marshal(new RecordExists('scan')).message, { status: 409 })
          default: return new Response(INCIDENT, { status: 500 })
        }
      },
    })
  })
  afterAll(async () => { await server.stop(true) })

  const get = async (path: string, protocolOptions?: unknown): Promise<unknown> => {
    const client = createApiService('test-client')
    client.ctx = {
      cfg: { service: 'api-tests', security: { unsecure: true }, services: {} },
      entrypoint: () => ({
        alias: 'scan', route: { route: { method: RouteMethod.GET, protocolOptions } }, path: () => path,
        address: () => ({ host: '127.0.0.1', port: server.port, secure: false }),
      }),
      hasService: () => false,
    } as never
    const reply = provideResponse<unknown>()
    await client.handler({ alias: 'scan', params: {}, query: {}, headers: {}, path } as unknown as AbstractRequest, reply)
    if (reply.error != null) {
      throw reply.error
    }

    return reply.value
  }

  test('hands the caller the very bytes; undeclared they arrive as broken text, as ever', async () => {
    const answer = await get('/bytes', binaryAnswer())
    expect(answer).toBeInstanceOf(Uint8Array)
    expect(Buffer.from(answer as Uint8Array).equals(Buffer.from(BYTES))).toBe(true)
    expect(typeof await get('/bytes')).toBe('string')
    expect((await get('/empty', binaryAnswer()) as Uint8Array).byteLength).toBe(0)
  })

  test('keeps the typed error of a refusal and the incident of a fault', async () => {
    const refused = await get('/refused', binaryAnswer()).catch((error: unknown) => error)
    expect(refused).toBeInstanceOf(RecordExists)
    expect(refused).toMatchObject({ responseStatus: 409 })
    const crashed = await get('/crashed', binaryAnswer()).catch((error: unknown) => error)
    expect(crashed).toBeInstanceOf(ServerCrashedError)
    expect(crashed).toMatchObject({ responseStatus: 500, incidentId: INCIDENT })
  })

  test('stands beside a streamed body, and on HTTP routes alone', () => {
    const both = { protocolOptions: { ...streamBody({ maxBytes: 10 }), ...binaryAnswer() } }
    expect([isBinaryAnswer(both), streamBodyOf({ alias: 'scan', ...both })?.maxBytes]).toEqual([true, 10])
    expect([isBinaryAnswer({}), isBinaryAnswer({ protocolOptions: streamBody({ maxBytes: 10 }) })]).toEqual([false, false])
    expect(isBinaryAnswer({ protocol: RouteProtocols.SOCKET, protocolOptions: binaryAnswer() })).toBe(false)
  })
})
