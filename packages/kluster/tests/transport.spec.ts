import { afterAll, describe, expect, test } from 'bun:test'
import { CoreV1Api, CustomObjectsApi, KubeConfig } from '@kubernetes/client-node'
import { KlusterAnswerLost, createKlusterTransport, isNotFoundError } from '../src/index.js'

/** A real HTTP server standing where the API server stands; `silent` requests are never answered. */
const serve = (answer: (request: Request, nth: number) => Response | Promise<Response>) => {
  const seen: string[] = []
  const server = Bun.serve({
    port: 0, hostname: '127.0.0.1', idleTimeout: 0,
    fetch: request => {
      seen.push(`${request.method} ${new URL(request.url).pathname}`)

      return answer(request, seen.length)
    },
  })
  servers.push(server)
  const config = new KubeConfig()
  config.loadFromClusterAndUser(
    { name: 'test', server: `http://127.0.0.1:${server.port}`, skipTLSVerify: true }, { name: 'test', token: 'test' })

  return { config: createKlusterTransport({ answerMs: 150, reads: 3 }).bind(config), seen }
}

const servers: { stop: (now?: boolean) => unknown }[] = []
const silent = (): Promise<Response> => new Promise(() => undefined)
const pod = { apiVersion: 'v1', kind: 'Pod', metadata: { name: 'one' } }

afterAll(() => { servers.forEach(server => server.stop(true)) })

describe('a request to the cluster always ends', () => {
  test('an answered read and its authentication are what the library makes them', async () => {
    const { config, seen } = serve(request =>
      request.headers.get('authorization') === 'Bearer test' ? Response.json(pod) : new Response('', { status: 401 }))
    const read = await config.makeApiClient(CoreV1Api).readNamespacedPod({ name: 'one', namespace: 'default' })
    expect(read.metadata?.name).toBe('one')
    expect(seen).toEqual(['GET /api/v1/namespaces/default/pods/one'])
  })

  test('a read whose answer is lost is asked again', async () => {
    const { config, seen } = serve((_, nth) => nth < 3 ? silent() : Response.json(pod))
    const read = await config.makeApiClient(CoreV1Api).readNamespacedPod({ name: 'one', namespace: 'default' })
    expect(read.metadata?.name).toBe('one')
    expect(seen).toHaveLength(3)
  })

  test('an answer that stops half-way is lost too', async () => {
    const { config, seen } = serve((_, nth) => nth > 1 ? Response.json(pod)
      : new Response(new ReadableStream({ start: out => out.enqueue(new TextEncoder().encode('{"kind":')) })))
    const read = await config.makeApiClient(CoreV1Api).readNamespacedPod({ name: 'one', namespace: 'default' })
    expect(read.kind).toBe('Pod')
    expect(seen).toHaveLength(2)
  })

  test('a read nobody ever answers fails by name', async () => {
    const { config, seen } = serve(silent)
    const failure = await config.makeApiClient(CoreV1Api)
      .readNamespacedPod({ name: 'one', namespace: 'default' }).catch(error => error)
    expect(failure).toBeInstanceOf(KlusterAnswerLost)
    expect(failure.message).toContain('GET /api/v1/namespaces/default/pods/one')
    expect(seen).toHaveLength(3)
  })

  test('a write is sent once: it may have landed', async () => {
    const { config, seen } = serve(silent)
    const failure = await config.makeApiClient(CustomObjectsApi).createNamespacedCustomObject({
      group: 'g', version: 'v1', namespace: 'default', plural: 'routes', body: { metadata: { name: 'one' } },
    }).catch(error => error)
    expect(failure).toBeInstanceOf(KlusterAnswerLost)
    expect(seen).toEqual(['POST /apis/g/v1/namespaces/default/routes'])
  })

  test('a refusal stays the refusal the library reports', async () => {
    const { config, seen } = serve(() => Response.json({ kind: 'Status', code: 404, reason: 'NotFound' }, { status: 404 }))
    const failure = await config.makeApiClient(CoreV1Api)
      .readNamespacedPod({ name: 'gone', namespace: 'default' }).catch(error => error)
    expect(isNotFoundError(failure)).toBe(true)
    expect(seen).toHaveLength(1)
  })

  test('a followed log stays open for as long as it is read', async () => {
    const { config } = serve(async () => {
      await Bun.sleep(400)

      return new Response('a line', { headers: { 'content-type': 'text/plain' } })
    })
    const lines = await config.makeApiClient(CoreV1Api).readNamespacedPodLog({ name: 'one', namespace: 'default', follow: true })
    expect(lines).toBe('a line')
  })
})
