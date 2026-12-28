import Fastify from 'fastify'
import { logger } from '@owlmeans/log'
import type { ServerConfig } from '@owlmeans/server-context'
import { CLOSED_HOST, OPENED_HOST, PORT } from './consts.js'
import type { ApiPortHold, ApiPortHoldOptions } from './types.js'

/**
 * Own the app's port while the context initializes, and answer for the app until `listen()`
 * takes over.
 *
 * The API server itself cannot do this: it builds its route table from the entrypoints the
 * context knows about, so it can only bind AFTER `init()` resolves — and Fastify refuses new
 * routes once it is listening. Without a hold, the whole boot window, and every way a boot can
 * fail, leaves nothing on the port; the edge then answers a bare upstream connect error that
 * names neither the app nor the reason, which is indistinguishable from a crashed pod or an app
 * that was never installed.
 *
 * So the boot sequence an app wants is:
 *
 *     const hold = await holdApiPort(cfg, { okPath, payload })   // bind FIRST
 *     try { ...initialize... } catch { record the failure; return }  // hold keeps answering
 *     await hold.release()
 *     await context.getApiServer().listen()
 *
 * Everything that is not the health path answers **503, not 404**: the routes the app really
 * serves do not exist yet, and "no such route" would be a lie that outlives the boot.
 *
 * The port and host are resolved exactly as `listen()` resolves them — from the service's own
 * declaration in `cfg.services[cfg.service]` — so the hold and the server can never disagree
 * about which socket they are trading.
 *
 * A process that serves no routes never releases its hold — the hold is its health endpoint for life, and the
 * thing that keeps its event loop alive. Such a process passes `leave`: whatever stops the work it does (a queue
 * worker's `stop()`), awaited on SIGTERM before the hold closes and the process exits 0. Without it nothing ever
 * ends the process: a library that stops consuming on the signal leaves the exit to the application, the hold
 * keeps the loop alive, and every rollout or rebuild waits its whole grace period and kills it.
 *
 * A bind failure here (EADDRINUSE above all) throws to the caller and must be treated as fatal:
 * a process that continues past it ends the boot with nothing listening and nothing holding the
 * event loop, i.e. a clean exit 0 while a predecessor keeps serving stale code. Name the error
 * and exit non-zero — that is what makes a supervisor reclaim the port instead of respawning
 * into it.
 */
export const holdApiPort = async (
  cfg: ServerConfig, opts: ApiPortHoldOptions = {}
): Promise<ApiPortHold> => {
  const config = cfg.services[cfg.service]
  const port = config?.internalPort ?? config?.port ?? PORT
  const host = config?.opened === true ? OPENED_HOST : CLOSED_HOST

  const payload = opts.payload ?? (() => ({ status: 'OK' }))

  // Quiet and disposable: no logger, no plugins, and connections are force-closed on release so
  // the handover to the real server is bounded rather than waiting out a keep-alive.
  const server = Fastify({ logger: false, forceCloseConnections: true })

  if (opts.okPath != null) {
    server.all(opts.okPath, async (_request, reply) => {
      return await reply.code(200).send(payload())
    })
  }
  server.setNotFoundHandler(async (_request, reply) => {
    return await reply.code(503).send(payload())
  })

  await server.listen({ port, host })
  const log = logger('server')
  log.info(`api-server: holding ${host}:${port} for the boot${opts.okPath != null ? ` (${opts.okPath})` : ''}`, undefined, { event: 'server.hold' })

  let onTerminate: (() => void) | undefined
  if (opts.leave != null) {
    const leave = opts.leave
    onTerminate = () => {
      void (async () => {
        await leave().catch((error: unknown) => { log.error('api-server: leaving failed', { error }) })
        await server.close().catch(() => undefined)
        log.info('api-server: left on SIGTERM', undefined, { event: 'server.left' })
        process.exit(0)
      })()
    }
    process.once('SIGTERM', onTerminate)
  }

  return {
    release: async () => {
      if (onTerminate != null) {
        process.off('SIGTERM', onTerminate)
        onTerminate = undefined
      }
      await server.close()
    },
  }
}
