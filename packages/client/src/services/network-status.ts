import { createLazyService } from '@owlmeans/context'
import type { BasicConfig, BasicContext } from '@owlmeans/context'
import { API_NETWORK_STATUS } from '@owlmeans/api'
import { DEFAULT_POLL_FAILURE_LIMIT, DEFAULT_POLL_OUTAGE_MS, NETWORK_RETRY_WINDOW_MS } from './network-status/consts.js'
import { CAUSE_RANK, UNLOAD_GRACE_MS } from './network-status/consts.local.js'
import type {
  NetworkCause, NetworkState, NetworkStatusListener, NetworkStatusOptions, NetworkStatusService,
  NetworkStatusServiceAppend, NetworkStatusSettings,
} from './network-status/types.js'

/**
 * The network status of an app's HTTP calls — what the api client reports into and what a
 * "connection looks unstable" notice or a "can't reach the server" prompt reads.
 *
 * A lazy service: the api client may report before the context has initialized, and the first
 * lookup starts the browser watch (`offline` → unstable, `online` → retry, unload → ignore). Every
 * browser global is guarded, so it runs unchanged in Bun or Node.
 */
export const createNetworkStatusService = (
  alias: string = API_NETWORK_STATUS, options: NetworkStatusOptions = {}
): NetworkStatusService => {
  const now = options.now ?? Date.now
  const retryWindow = options.retryWindowMs ?? NETWORK_RETRY_WINDOW_MS
  const listeners = new Set<NetworkStatusListener>()
  const retryListeners = new Set<() => void>()
  let current: NetworkState = 'online'
  let retrying = false
  let cause: NetworkCause | null = null
  let pollFailures = 0
  let outageStart: number | null = null
  let unloading = false
  let watching = false
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let unloadTimer: ReturnType<typeof setTimeout> | undefined

  const settings = (): Required<NetworkStatusSettings> => {
    const http = (service.ctx?.cfg as { http?: NetworkStatusSettings } | undefined)?.http
    return {
      pollFailureLimit: http?.pollFailureLimit ?? DEFAULT_POLL_FAILURE_LIMIT,
      pollOutageMs: http?.pollOutageMs ?? DEFAULT_POLL_OUTAGE_MS,
    }
  }

  /** The worse of the current cause and `next`; `online` clears it. */
  const causeOf = (state: NetworkState, next?: NetworkCause): NetworkCause | null => {
    if (state === 'online') {
      return null
    }
    if (next == null) {
      return cause
    }

    return cause == null || CAUSE_RANK[next] > CAUSE_RANK[cause] ? next : cause
  }

  const emit = (state: NetworkState, nextRetrying: boolean, next?: NetworkCause): void => {
    const nextCause = causeOf(state, next)
    if (state === current && nextRetrying === retrying && nextCause === cause) {
      return
    }
    current = state
    retrying = nextRetrying
    cause = nextCause
    listeners.forEach(listener => listener(current, retrying, cause))
  }

  const stopRetrying = (): void => {
    clearTimeout(retryTimer)
    retryTimer = undefined
  }

  /** A report that decides the state — and ends a `retry()` that was waiting for one. */
  const settle = (state: NetworkState, next?: NetworkCause): void => {
    stopRetrying()
    emit(state, false, next)
  }

  /** A failure never lifts `lost`: only an answer, or a `retry()` without pollers, does. */
  const failed = (next: NetworkCause): void => settle(current === 'lost' ? 'lost' : 'unstable', next)

  const reset = (): void => {
    pollFailures = 0
    outageStart = null
  }

  const retry = (): void => {
    if (retryListeners.size === 0) {
      reset()
      settle('online')
      return
    }
    if (current === 'lost') {
      stopRetrying()
      emit('lost', true)
      retryTimer = setTimeout(() => {
        retryTimer = undefined
        emit(current, false)
      }, retryWindow)
    }
    retryListeners.forEach(listener => listener())
  }

  const watch = (): void => {
    if (watching || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return
    }
    watching = true
    window.addEventListener('offline', () => {
      if (!unloading && current === 'online') emit('unstable', false, 'waiting')
    })
    window.addEventListener('online', () => { retry() })
    // A page being left aborts its requests; those are not the connection's fault.
    window.addEventListener('pagehide', () => { unloading = true })
    window.addEventListener('pageshow', () => {
      clearTimeout(unloadTimer)
      unloading = false
    })
    window.addEventListener('beforeunload', () => {
      unloading = true
      clearTimeout(unloadTimer)
      unloadTimer = setTimeout(() => { unloading = false }, UNLOAD_GRACE_MS)
    })
  }

  const service: NetworkStatusService = createLazyService<NetworkStatusService>(alias, {
    reportRetry: () => {
      if (!unloading && current !== 'lost') emit('unstable', retrying, 'retrying')
    },

    reportFailure: () => {
      if (!unloading) failed('failed')
    },

    reportExhausted: () => {
      if (!unloading) settle('lost')
    },

    reportPollFailure: () => {
      if (unloading) {
        return
      }
      const { pollFailureLimit, pollOutageMs } = settings()
      pollFailures += 1
      outageStart ??= now()
      if (pollFailures >= pollFailureLimit && now() - outageStart >= pollOutageMs) {
        settle('lost')
        return
      }
      failed('waiting')
    },

    reportAnswer: () => {
      if (unloading) {
        return
      }
      reset()
      settle('online')
    },

    state: () => current,

    retrying: () => retrying,

    cause: () => cause,

    subscribe: listener => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },

    retry,

    onRetry: listener => {
      retryListeners.add(listener)
      return () => { retryListeners.delete(listener) }
    },
  }, service => async () => {
    watch()
    service.initialized = true
  })

  return service
}

/**
 * Register the network status under `API_NETWORK_STATUS` and add `ctx.networkStatus()`.
 * Idempotent; an app that never calls it reports nothing and behaves as before.
 */
export const appendNetworkStatus = <C extends BasicConfig = BasicConfig, T extends BasicContext<C> = BasicContext<C>>(
  ctx: T, alias: string = API_NETWORK_STATUS
): T & NetworkStatusServiceAppend => {
  const _ctx = ctx as T & NetworkStatusServiceAppend
  if (!ctx.hasService(alias)) {
    ctx.registerService(createNetworkStatusService(alias))
  }
  _ctx.networkStatus = () => ctx.service<NetworkStatusService>(alias)

  return _ctx
}
