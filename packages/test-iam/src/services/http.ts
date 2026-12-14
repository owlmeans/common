import middie from '@fastify/middie'
import { createService } from '@owlmeans/context'
import Fastify from 'fastify'
import { IAM_MOCK_HOST, IAM_MOCK_HTTP } from '../consts.js'
import type { IamMockHttp } from './types.js'

/**
 * A bare Fastify server with Middie — what `@owlmeans/server-oidc-provider` mounts its provider on.
 * No helmet and no CORS: the mock is plain HTTP on the loopback interface, where a hardened header
 * set (`upgrade-insecure-requests`) would break the very flows it serves.
 */
export const makeIamMockHttp = (port: number, alias: string = IAM_MOCK_HTTP): IamMockHttp => {
  const server = Fastify({ logger: false, forceCloseConnections: true })
  let listening = false

  const service: IamMockHttp = createService<IamMockHttp>(alias, {
    server,

    listen: async () => {
      await server.listen({ host: IAM_MOCK_HOST, port })
      listening = true
    },

    close: async () => {
      if (listening) {
        listening = false
        await server.close()
      }
    },
  }, http => async () => {
    await http.server.register(middie)
    http.initialized = true
  })

  return service
}
