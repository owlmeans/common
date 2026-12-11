import type { BasicClientConfig } from '@owlmeans/client-config'
import type { BasicContext } from '@owlmeans/context'
import type { HttpClientSettings } from './retry/types.js'

export interface Config extends BasicClientConfig {
  http?: HttpClientSettings
}

export interface Context<C extends Config = Config> extends BasicContext<C> {
}
