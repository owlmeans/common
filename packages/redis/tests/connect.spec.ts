import { describe, expect, test } from 'bun:test'
import { config, makeServerContext } from '@owlmeans/server-context'
import type { ServerConfig, ServerContext } from '@owlmeans/server-context'
import type { RedisDbService } from '@owlmeans/redis-resource'
import { appendRedis, DEFAULT_ALIAS } from '@owlmeans/redis'
import { gate } from './context.js'

/**
 * Two first users of one connection at once — two queues counted together, a queue and a cache
 * read in one `Promise.all` — used to race: both saw no client, both opened one, and the second
 * threw "Cannot replace existing redis client". The service opens ONE client per alias.
 */
describe('@owlmeans/redis — one client per alias under concurrent first use', () => {
  if (gate.skip) {
    test.skip(gate.reason ?? 'redis gate closed', () => { })
    return
  }

  const boot = (): { context: ServerContext<ServerConfig>, service: RedisDbService } => {
    const url = new URL(gate.env.REDIS_URL as string)
    const cfg: ServerConfig = config('redis-connect-test', {
      dbs: [{
        service: DEFAULT_ALIAS,
        alias: DEFAULT_ALIAS,
        host: url.hostname,
        port: url.port !== '' ? Number(url.port) : 6379,
        user: url.username !== '' ? url.username : undefined,
        secret: decodeURIComponent(url.password),
        schema: 'omt-connect',
      }]
    } as Partial<ServerConfig>)
    const context = makeServerContext(cfg) as ServerContext<ServerConfig>
    appendRedis(context)
    context.configure()

    return { context, service: context.service<RedisDbService>(DEFAULT_ALIAS) }
  }

  test('concurrent first uses share one connection attempt', async () => {
    const { service } = boot()

    await Promise.all([service.initialize(), service.initialize(), service.initialize()])

    const clients = Object.values(service.clients)
    expect(clients).toHaveLength(1)
    // A later use finds the client and opens nothing.
    await service.initialize()
    expect(Object.values(service.clients)).toEqual(clients)
    await clients[0].quit()
  })

  test('concurrent first reads through the service answer from the one client', async () => {
    const { service } = boot()

    const [first, second] = await Promise.all([service.client(), service.client()])

    expect(first).toBe(second)
    expect(Object.values(service.clients)).toHaveLength(1)
    await first.quit()
  })
})
