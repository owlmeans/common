import { useState } from 'react'
import type { FC } from 'react'
import type { NetworkFailure } from '@owlmeans/api'
import type { NetworkStatusService } from '@owlmeans/client'
import { useNetworkRetryEffect, useNetworkStatus } from '@owlmeans/client'
import { useContext } from '../../src/index.js'

/** The failure every harness report carries — what the api client reports for a dropped request. */
const FAILURE: NetworkFailure = { alias: 'harness:network', reason: 'network', code: 'ERR_NETWORK' }

/** The one socket the network screen loses, to prove the socket dialog wins over the network one. */
const HARNESS_SOCKET_ID = 'harness-network-socket'

interface NetworkStatusAppend { networkStatus: () => NetworkStatusService }

/**
 * Drives the SAME network status service `NetworkStatusNotice` and `NetworkReloadDialog` read,
 * exactly the way the api client does — through its reporter members, never a prop of either
 * component: any call anywhere in the app can put them up.
 *
 * `#net-retried` counts the retry listener's runs (`useNetworkRetryEffect`), the way a poller
 * re-runs its feed when the dialog's "Try again" is pressed.
 */
export const NetworkStatusScreen: FC = () => {
  const context = useContext()
  const network = () => (context as unknown as NetworkStatusAppend).networkStatus()
  const state = useNetworkStatus()
  const [retried, setRetried] = useState(0)
  useNetworkRetryEffect(() => setRetried(n => n + 1))

  return <div id="network-status">
    network-status-screen
    <span id="net-state">{state}</span>
    <span id="net-retried">{retried}</span>
    <button id="net-unstable" onClick={() => network().reportRetry(FAILURE)}>retrying</button>
    <button id="net-failed" onClick={() => network().reportFailure(FAILURE)}>failed, not repeated</button>
    <button id="net-poll" onClick={() => network().reportPollFailure(FAILURE)}>poll skipped</button>
    <button id="net-online" onClick={() => network().reportAnswer(FAILURE.alias)}>answered</button>
    <button id="net-lost" onClick={() => network().reportExhausted(FAILURE)}>exhausted</button>
    <button id="socket-lost" onClick={() => context.socketStatus().report(HARNESS_SOCKET_ID, 'lost')}>
      lose socket
    </button>
    <button id="socket-online" onClick={() => context.socketStatus().report(HARNESS_SOCKET_ID, 'online')}>
      socket back
    </button>
  </div>
}
