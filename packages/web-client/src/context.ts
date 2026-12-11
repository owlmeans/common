
import { appendNetworkStatus, makeClientContext } from '@owlmeans/client'
import { appendApiRetry, BROWSER_RETRY_POLICY } from '@owlmeans/api'
import { AppConfig, AppContext } from './types.js'
import { AUTH_RESOURCE } from '@owlmeans/client-auth'
import { appendWebDbService } from '@owlmeans/web-db'
import { appendClientResource } from '@owlmeans/client-resource'
import { useContext as useCtx } from '@owlmeans/client'
import { extractPrimaryHost } from './helper.js'
import { appendWebAuthService } from './service.js'
import { appendWebRouter } from '@owlmeans/web-router'
import { appendWebLogin } from './login/service.js'

export const makeContext = <C extends AppConfig = AppConfig, T extends AppContext<C> = AppContext<C>>(
  cfg: C
): T => {
  const context = makeClientContext(cfg) as T
  extractPrimaryHost<C, T>(context)

  // Every call retries a transient failure (unless the app's `cfg.http.retry` says otherwise) and
  // reports into the network status a notice or a reload prompt reads.
  appendApiRetry<C, T>(context, BROWSER_RETRY_POLICY)
  appendNetworkStatus<C, T>(context)

  appendWebAuthService<C, T>(context)
  appendWebDbService<C, T>(context)
  appendClientResource<C, T>(context, AUTH_RESOURCE)
  appendWebRouter<C, T>(context)
  appendWebLogin<C, T>(context)

  return context
}

export const useContext = <C extends AppConfig = AppConfig,T extends AppContext<C> = AppContext<C>>() =>
  useCtx<C,T>()
