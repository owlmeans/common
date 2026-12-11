# @owlmeans/client-socket

React hook and factory for WebSocket connections via OwlMeans entrypoint routing.

## Overview

- `socketClientHelper.ws(entrypoint, request?)` — creates a `Connection` from the entrypoint's URL and opens a WebSocket
- `useWs(entrypoint, request?)` — React hook wrapping `ws()` with lifecycle management; pass a
  protocol-bound entrypoint directly
- The returned `Connection` implements `@owlmeans/socket`'s `Connection` interface

## Installation

```bash
bun add @owlmeans/client-socket@^0.2.8-rc.0
```

## Usage

Connect to a WebSocket entrypoint and observe events:

```typescript
import { useWs } from '@owlmeans/client-socket'
import { MessageType } from '@owlmeans/socket'
import { useContext } from '@owlmeans/web-client'
import { appProtocols } from 'my-app-common'

function ThinkingPanel({ storyId }: { storyId: string }) {
  const context = useContext()
  const conn = useWs(context.entrypoint(appProtocols.api.storyThinking), { params: { id: storyId } })

  useEffect(() => {
    if (!conn) return
    const unsubscribe = conn.observe<ThinkingEvent>('thinking-update', async (event) => {
      dispatch({ type: 'update', payload: event.payload })
    })
    return unsubscribe
  }, [conn])
}
```

Direct connection (non-hook):

```typescript
import { socketClientHelper } from '@owlmeans/client-socket'
import { appProtocols } from 'my-app-common'

const wsEntrypoint = context.entrypoint(appProtocols.api.storyThinking)
const connection = await socketClientHelper.ws(wsEntrypoint, { params: { id: storyId } })
```

## API

### `socketClientHelper.ws(entrypoint, request?, options?): Promise<Connection>`

Builds the entrypoint's URL, opens a WebSocket, and returns a `Connection` once the socket opens.
`options` (`WsOptions`): `reconnect` (`false` or a partial `ReconnectPolicy`), `beforeConnect`
(runs before every attempt) and `track`.

Every connection reports its health into the shared socket status (`appendSocketStatus`) that
`@owlmeans/web-panel`'s "connection lost" dialog reads. `track: false` opens a detached connection
the status never sees — never `reconnecting` or `lost`, never the dialog, never revived by
`retry()` — while authentication, messages, reconnection and `close` work the same:

```typescript
// A one-shot session socket: a refusal or its own end is not the page's lost connection.
const session = await socketClientHelper.ws(wsEntrypoint, undefined, { reconnect: false, track: false })
```

### `useWs(entrypoint, request?, options?): Connection | null`

React hook version of `ws()`. Returns `null` while connecting. Manages connection lifecycle (opens
on mount, closes on unmount). Alias input is reserved for a dynamic external boundary; application
code calls `context.entrypoint(protocol)` first.

## Related Packages

- [`@owlmeans/socket`](../socket) — `Connection` interface with `notify`, `observe`, `call` methods
- [`@owlmeans/server-socket`](../server-socket) — server-side connection handler
- [`@owlmeans/client-entrypoint`](../client-entrypoint) — protocol bindings passed to `ws()`

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.8-rc.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
