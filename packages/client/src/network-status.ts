import { useCallback, useEffect, useRef, useState } from 'react'
import { API_NETWORK_STATUS } from '@owlmeans/api'
import type { BasicContext } from '@owlmeans/context'
import { useContext } from './context.js'
import type { NetworkCause, NetworkState, NetworkStatusService } from './services/network-status/types.js'

const readNetworkStatusService = (ctx: BasicContext<any>): NetworkStatusService | null => {
  try {
    return typeof ctx.hasService === 'function' && ctx.hasService(API_NETWORK_STATUS)
      ? ctx.service<NetworkStatusService>(API_NETWORK_STATUS) : null
  } catch {
    // Registered but not handed out yet — a component that renders beside the router mounts before
    // the router's effect has initialized the context. "Not ready yet", never a crashed render.
    return null
  }
}

/** The network status once the context can hand it out; `null` while it cannot, or never will. */
const useNetworkStatusService = (): NetworkStatusService | null => {
  const ctx = useContext() as unknown as BasicContext<any>
  const [service, setService] = useState<NetworkStatusService | null>(() => readNetworkStatusService(ctx))

  useEffect(() => {
    if (service != null) return
    let cancelled = false
    void ctx.waitForInitialized?.().then(() => { if (!cancelled) setService(readNetworkStatusService(ctx)) })
    return () => { cancelled = true }
  }, [ctx, service])

  return service
}

/**
 * The state of the app's HTTP calls (`online`, `unstable`, `lost`), or `online` when the context has
 * no network status (`appendNetworkStatus`) or has not finished initializing.
 */
export const useNetworkStatus = (): NetworkState => {
  const service = useNetworkStatusService()
  const [state, setState] = useState<NetworkState>(() => service?.state() ?? 'online')

  useEffect(() => {
    if (service == null) return
    setState(service.state())
    return service.subscribe(next => setState(next))
  }, [service])

  return state
}

/**
 * Why the connection looks unstable (`failed`, `retrying`, `waiting` — the worst since the last
 * answer), or `null` while `online` or without a network status — what a notice words itself by.
 */
export const useNetworkCause = (): NetworkCause | null => {
  const service = useNetworkStatusService()
  const [cause, setCause] = useState<NetworkCause | null>(() => service?.cause() ?? null)

  useEffect(() => {
    if (service == null) return
    setCause(service.cause())
    return service.subscribe((_state, _retrying, next) => setCause(next))
  }, [service])

  return cause
}

/**
 * `retry` asks again (`NetworkStatusService.retry()`); `retrying` is true from a retry of a lost
 * state until the next report settles it — what keeps a "Try again" button busy.
 */
export const useNetworkRetry = (): { retry: () => void, retrying: boolean } => {
  const service = useNetworkStatusService()
  const [retrying, setRetrying] = useState(() => service?.retrying() ?? false)

  useEffect(() => {
    if (service == null) return
    setRetrying(service.retrying())
    return service.subscribe((_state, next) => setRetrying(next))
  }, [service])

  const retry = useCallback(() => { service?.retry() }, [service])

  return { retry, retrying }
}

/**
 * Run `cb` on every network retry — a poller re-reads at once when a person presses "Try again" or
 * the browser comes back online. The latest `cb` runs; the subscription lives as long as the component.
 */
export const useNetworkRetryEffect = (cb: () => void): void => {
  const service = useNetworkStatusService()
  const latest = useRef(cb)

  useEffect(() => { latest.current = cb }, [cb])

  useEffect(() => {
    if (service == null) return
    return service.onRetry(() => latest.current())
  }, [service])
}
