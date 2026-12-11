import { appendAuthService, AUTH_CACHE } from '@owlmeans/server-auth'
import { makeServerContext } from '@owlmeans/server-context'
import type { AppConfig, AppContext } from './types.js'
import { appendApiServer } from '@owlmeans/server-api'
import { appendApiClient, appendApiRetry, SERVER_RETRY_POLICY } from '@owlmeans/api'
import { appendStaticResource } from '@owlmeans/static-resource'
import { appendSocketService, createSocketMiddleware } from '@owlmeans/server-socket'

export const makeContext = <C extends AppConfig, T extends AppContext<C>>(cfg: C, customize: boolean = false): T => {
  const context = makeServerContext(cfg) as T

  appendApiServer<C, T>(context)
  appendApiClient<C, T>(context)
  // Service-to-service calls repeat only what provably never left: refused connects, 408 and a
  // short 429 Retry-After. A timeout or a 5xx is never repeated (`cfg.http.retry` overrides).
  appendApiRetry<C, T>(context, SERVER_RETRY_POLICY)
  appendSocketService<C, T>(context)

  context.registerMiddleware(createSocketMiddleware())

  appendStaticResource<C, T>(context)
  if (!customize && !context.hasResource(AUTH_CACHE)) {
    appendStaticResource<C, T>(context, AUTH_CACHE)
    appendAuthService<C, T>(context)
  }

  return context
}
