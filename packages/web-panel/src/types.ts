
import type { WithFlowConfig } from '@owlmeans/flow'
import type { AppConfig as Config, AppContext as Context, RenderOptions } from '@owlmeans/web-client'
import type { FlowService } from '@owlmeans/web-flow'
import type { SocketClientSettings, SocketStatusServiceAppend } from '@owlmeans/client-socket'
import type { HttpClientSettings } from '@owlmeans/api'
import type { NetworkStatusSettings } from '@owlmeans/client'
import type { PanelCookieConsentConfig } from './consent/types.js'

export interface AppConfig extends Config, WithFlowConfig {
  socket?: SocketClientSettings & {
    /**
     * Show `SocketReloadDialog` — a global, blocking "try again / reload the page" prompt — once every
     * socket in the app has given up reconnecting (`useSocketStatus() === 'lost'`). Off by
     * default: an app opts in once it has decided that outcome deserves a full-page prompt
     * rather than the caller's own fallback UI.
     */
    reloadDialog?: boolean
  }
  /** The browser's HTTP retries and status thresholds, plus the opt-in network visuals. */
  http?: PanelHttpSettings
  /** How the cookie consent asks — the bar or the window, and where (`geo`). See `./consent`. */
  cookieConsent?: PanelCookieConsentConfig
}

export interface PanelHttpSettings extends HttpClientSettings, NetworkStatusSettings {
  /**
   * Show `NetworkStatusNotice` — one non-blocking "connection looks unstable" toast while the
   * state is `unstable`, worded by its cause (retrying, an action not repeated, waiting). Off by default.
   */
  notice?: boolean
  /**
   * Show `NetworkReloadDialog` — a global, blocking "try again / reload the page" prompt once the
   * retries ran out (`useNetworkStatus() === 'lost'`). Off by default; the socket dialog wins.
   */
  reloadDialog?: boolean
}

export interface AppContext<C extends AppConfig = AppConfig> extends Context<C>, SocketStatusServiceAppend {
  flow: () => FlowService
}

export interface WebRenderOptions extends RenderOptions {
  rootClassName?: string
}
