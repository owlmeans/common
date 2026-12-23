import { AppType, makeBasicContext, type BasicConfig, type BasicContext } from '@owlmeans/context'
import { createStaticResource } from '@owlmeans/static-resource'
import type { ClientContext } from '@owlmeans/client'
import type { ClientConfig } from '@owlmeans/client-context'
import { FLOW_STATE } from '../src/consts.js'
import type { SuspendedLandingRecord } from '../src/types.js'
import type { TestContextOptions } from './types.js'

/**
 * The smallest context `suspendFlow`/`resumeSuspendedFlow` need: a `FLOW_STATE` resource and
 * nothing else. A static resource is a real `Resource` implementation, so this exercises the
 * actual save/load/delete contract rather than a stand-in for it — the same pattern
 * `@owlmeans/client-auth`'s own tests use for a client-side resource.
 */
export const makeTestContext = (
  withResource: boolean = true, opts: TestContextOptions = {}
): ClientContext<ClientConfig> => {
  const service = 'client-flow-tests'
  const cfg: BasicConfig = {
    ready: false, service, type: AppType.Frontend,
    // The application's own service entry carries its base, as `web-client` gives every application.
    services: opts.base != null ? { [service]: { service, type: AppType.Frontend, host: 'example.com', base: opts.base } } : {},
  } as BasicConfig
  const context = makeBasicContext(cfg) as BasicContext<BasicConfig>

  if (withResource) {
    // A static resource of one key is one store for every context that names it — the browser's
    // storage of an origin, which every application on it shares.
    context.registerResource(createStaticResource<SuspendedLandingRecord>(FLOW_STATE, opts.store ?? 'client-flow-landing-tests'))
  }

  return context as unknown as ClientContext<ClientConfig>
}
