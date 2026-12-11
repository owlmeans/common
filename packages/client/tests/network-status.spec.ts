import { afterEach, describe, expect, test } from 'bun:test'
import { AppType, makeBasicContext } from '@owlmeans/context'
import type { BasicConfig } from '@owlmeans/context'
import { API_NETWORK_STATUS } from '@owlmeans/api'
import type { NetworkFailure } from '@owlmeans/api'
import { appendNetworkStatus, createNetworkStatusService } from '../src/services/network-status.js'
import type { NetworkState, NetworkStatusOptions, NetworkStatusSettings } from '../src/services/network-status/types.js'

const FAILURE: NetworkFailure = { alias: 'spec', reason: 'network', code: 'ERR_NETWORK' }

/** A context carrying the network status, the way an app's `makeContext` builds it. */
const makeStatus = (http: NetworkStatusSettings = {}, options: NetworkStatusOptions = {}) => {
  const ctx = makeBasicContext({
    ready: false, service: 'client-tests', type: AppType.Frontend, services: {}, http,
  } as BasicConfig)
  ctx.registerService(createNetworkStatusService(API_NETWORK_STATUS, options))
  const status = appendNetworkStatus(ctx).networkStatus()
  const seen: Array<[NetworkState, boolean]> = []
  status.subscribe((state, retrying) => { seen.push([state, retrying]) })
  return { ctx, status, seen }
}

const sleep = async (ms: number) => await new Promise(resolve => setTimeout(resolve, ms))

describe('the state machine', () => {
  test('retries and failures make it unstable, spent retries lost, an answer online again', () => {
    const { status, seen } = makeStatus()
    expect(status.state()).toBe('online')
    status.reportRetry(FAILURE)
    expect(status.state()).toBe('unstable')
    status.reportAnswer('spec')
    expect(status.state()).toBe('online')
    status.reportFailure(FAILURE)
    expect(status.state()).toBe('unstable')
    status.reportExhausted(FAILURE)
    expect(status.state()).toBe('lost')
    // Another call retrying, or failing, does not lift `lost`; only an answer does.
    status.reportRetry(FAILURE)
    status.reportFailure(FAILURE)
    expect(status.state()).toBe('lost')
    status.reportAnswer('spec')
    expect(seen.map(([state]) => state)).toEqual(['unstable', 'online', 'unstable', 'lost', 'online'])
  })

  test('the cause is the worst since the last answer: waiting < retrying < failed', () => {
    const { status } = makeStatus()
    expect(status.cause()).toBeNull()
    status.reportPollFailure(FAILURE)
    expect([status.state(), status.cause()]).toEqual(['unstable', 'waiting'])
    status.reportRetry(FAILURE)
    expect(status.cause()).toBe('retrying')
    status.reportPollFailure(FAILURE)
    expect(status.cause()).toBe('retrying')
    // A POST that lost its connection and was not repeated outranks everything until an answer.
    status.reportFailure(FAILURE)
    expect(status.cause()).toBe('failed')
    status.reportRetry(FAILURE)
    expect(status.cause()).toBe('failed')
    status.reportAnswer('spec')
    expect([status.state(), status.cause()]).toEqual(['online', null])
    status.reportRetry(FAILURE)
    expect(status.cause()).toBe('retrying')
  })

  test('failed polls are lost only after both the limit and the outage window', () => {
    let clock = 0
    const { status } = makeStatus({ pollFailureLimit: 3, pollOutageMs: 30_000 }, { now: () => clock })
    for (const at of [0, 1_000, 2_000, 3_000]) {
      clock = at
      status.reportPollFailure(FAILURE)
      expect(status.state()).toBe('unstable')
    }
    clock = 30_000
    status.reportPollFailure(FAILURE)
    expect(status.state()).toBe('lost')

    status.reportAnswer('spec')
    expect(status.state()).toBe('online')
    // The counters start over: a slow poller needs its limit too, however long the outage.
    clock = 100_000
    status.reportPollFailure(FAILURE)
    clock = 160_000
    status.reportPollFailure(FAILURE)
    expect(status.state()).toBe('unstable')
    clock = 220_000
    status.reportPollFailure(FAILURE)
    expect(status.state()).toBe('lost')
  })

  test('the defaults come from cfg.http and stand at 3 polls over 30 s', () => {
    let clock = 0
    const { status } = makeStatus({}, { now: () => clock })
    status.reportPollFailure(FAILURE)
    status.reportPollFailure(FAILURE)
    clock = 29_999
    status.reportPollFailure(FAILURE)
    expect(status.state()).toBe('unstable')
    clock = 30_000
    status.reportPollFailure(FAILURE)
    expect(status.state()).toBe('lost')
  })
})

describe('retry()', () => {
  test('without listeners nothing is left to ask: online at once', () => {
    const { status } = makeStatus()
    status.reportExhausted(FAILURE)
    status.retry()
    expect(status.state()).toBe('online')
    expect(status.retrying()).toBe(false)
  })

  test('with pollers it stays lost and retrying until the next report settles it', () => {
    const { status, seen } = makeStatus()
    let asked = 0
    const stop = status.onRetry(() => { asked += 1 })
    status.reportExhausted(FAILURE)
    status.retry()
    expect(asked).toBe(1)
    expect([status.state(), status.retrying()]).toEqual(['lost', true])
    status.reportPollFailure(FAILURE)
    expect([status.state(), status.retrying()]).toEqual(['lost', false])

    status.retry()
    expect(status.retrying()).toBe(true)
    status.reportAnswer('spec')
    expect([status.state(), status.retrying()]).toEqual(['online', false])
    expect(seen).toEqual([['lost', false], ['lost', true], ['lost', false], ['lost', true], ['online', false]])

    // Not lost: the pollers are asked, the state is left to their reports.
    status.reportFailure(FAILURE)
    status.retry()
    expect(asked).toBe(3)
    expect([status.state(), status.retrying()]).toEqual(['unstable', false])
    stop()
  })

  test('an unsettled retry ends at the window, still lost', async () => {
    const { status } = makeStatus({}, { retryWindowMs: 20 })
    status.onRetry(() => {})
    status.reportExhausted(FAILURE)
    status.retry()
    expect(status.retrying()).toBe(true)
    await sleep(40)
    expect([status.state(), status.retrying()]).toEqual(['lost', false])
  })
})

describe('the browser watch', () => {
  const globals = globalThis as { window?: unknown }
  afterEach(() => { delete globals.window })

  test('offline is unstable, online retries, reports after pagehide are ignored until pageshow', () => {
    const page = new EventTarget()
    globals.window = page
    const { status } = makeStatus()

    page.dispatchEvent(new Event('offline'))
    expect(status.state()).toBe('unstable')
    page.dispatchEvent(new Event('online'))
    expect(status.state()).toBe('online')

    page.dispatchEvent(new Event('pagehide'))
    status.reportExhausted(FAILURE)
    status.reportPollFailure(FAILURE)
    expect(status.state()).toBe('online')
    page.dispatchEvent(new Event('pageshow'))
    status.reportExhausted(FAILURE)
    expect(status.state()).toBe('lost')
  })

  test('beforeunload silences reports too', () => {
    const page = new EventTarget()
    globals.window = page
    const { status } = makeStatus()
    page.dispatchEvent(new Event('beforeunload'))
    status.reportFailure(FAILURE)
    expect(status.state()).toBe('online')
  })
})

describe('appendNetworkStatus', () => {
  test('registers once under API_NETWORK_STATUS and answers before the context initializes', () => {
    const ctx = makeBasicContext({ ready: false, service: 'client-tests', type: AppType.Frontend, services: {} } as BasicConfig)
    const first = appendNetworkStatus(ctx).networkStatus()
    const again = appendNetworkStatus(ctx).networkStatus()
    expect(again).toBe(first)
    expect(ctx.service(API_NETWORK_STATUS)).toBe(first)
    first.reportRetry(FAILURE)
    expect(first.state()).toBe('unstable')
  })
})
