import type { BasicConfig, BasicContext } from '@owlmeans/context'
import type { BasicRoute } from '@owlmeans/route'
import type { OidcConfigAppend } from '@owlmeans/server-oidc-provider'

/** One service of the mock: both answer on the same loopback port. */
export interface IamMockServiceRoute extends BasicRoute {
  service: string
  host: string
  port: number
}

/** The configuration of the mock's own context — what `@owlmeans/server-oidc-provider` reads. */
export interface IamMockConfig extends BasicConfig, OidcConfigAppend {
  services: Record<string, IamMockServiceRoute>
  security: { unsecure: boolean }
  debug: { all: boolean, [section: string]: boolean | undefined }
}

/** The mock's context: a basic one, so starting a mock never reconfigures the host process's logging. */
export interface IamMockContext extends BasicContext<IamMockConfig> { }
