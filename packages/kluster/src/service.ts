import { ACT_HOST, ACT_SERVICE, DEFAULT_ALIAS, DEFAULT_NAMESPACE } from './consts.js'
import type { KlusterService } from './types.js'
import { assertContext, createLazyService } from '@owlmeans/context'
import { KubeConfig, CoreV1Api, ApiException, NetworkingV1Api, AppsV1Api, CustomObjectsApi } from '@kubernetes/client-node'
import { readConfigValue } from '@owlmeans/server-config'
import { logger } from '@owlmeans/log'
import { klusterTransport } from './transport.js'
import type { Config, Context } from './types.local.js'

const log = logger('kluster')


export const isNotFoundError = (e: unknown): boolean => {
  if (e == null || typeof e !== 'object') return false
  const err = e as Record<string, unknown>
  // 1.4.0 ApiException uses .code
  if (err['code'] === 404) return true
  // 0.22.x HttpError used .statusCode
  if (err['statusCode'] === 404) return true
  // Some shapes nest status in .response or .body
  const body = err['body'] as Record<string, unknown> | undefined
  if (body?.['code'] === 404) return true
  const response = err['response'] as Record<string, unknown> | undefined
  if (response?.['statusCode'] === 404) return true
  return false
}

export const makeKlusterService = (alias: string = DEFAULT_ALIAS): KlusterService => {
  const location = `kluster:${alias}`

  const updateSelector = (selector: string): string =>
    selector.startsWith('/') || selector.startsWith('file:')
      ? readConfigValue(selector, selector) : selector

  const service: KlusterService = createLazyService<KlusterService>(alias, {
    getHostnames: async (selector, namespace) => {
      try {
        const ctx = assertContext<Config, Context>(service.ctx as Context, location)
        namespace ??= ctx.cfg.kluster?.namespace ?? DEFAULT_NAMESPACE

        const result = await service.api!.listNamespacedPod({ namespace, labelSelector: selector })

        return result.items.map(item => item.status?.podIP).filter(name => name != null)
      } catch (e) {
        if (e instanceof ApiException) {
          log.warn('Kubernetes pod lookup failed', { selector, namespace, code: e.code, error: e })
        } else {
          throw e
        }
        return []
      }
    },

    getServiceHostname: async (selector, namespace) => {
      try {
        const ctx = assertContext<Config, Context>(service.ctx as Context, location)
        namespace ??= ctx.cfg.kluster?.namespace ?? DEFAULT_NAMESPACE

        const result = await service.api!.listNamespacedService({ namespace, labelSelector: selector })

        return result.items?.[0]?.spec?.clusterIP ?? null
      } catch (e) {
        if (e instanceof ApiException) {
          log.warn('Kubernetes service lookup failed', { selector, namespace, code: e.code, error: e })
        } else {
          throw e
        }
        return selector
      }
    },

    dispatch: async <T>(action: string, query: string) => {
      query = updateSelector(query)
      switch (action) {
        case ACT_HOST:
          return service.getHostnames(query) as T
        case ACT_SERVICE:
          return service.getServiceHostname(query) as T
      }
      throw new SyntaxError(`Unknown kluster directive: ${action}`)
    },

    makeNetworkingApi: () => service.config!.makeApiClient(NetworkingV1Api),

    makeAppsApi: () => service.config!.makeApiClient(AppsV1Api),

    makeCustomObjectsApi: () => service.config!.makeApiClient(CustomObjectsApi),
  }, service => async () => {
    if (service.config == null || service.api == null) {
      service.config = new KubeConfig()
      service.config.loadFromDefault()
      klusterTransport.bind(service.config)
      service.api = service.config.makeApiClient(CoreV1Api)
    }

    service.initialized = true
  })

  return service
}
