---
name: reload
description: The global connection prompts — SocketReloadDialog (cfg.socket.reloadDialog) for sockets, and for HTTP calls the NetworkStatusNotice toast (cfg.http.notice) and the NetworkReloadDialog (cfg.http.reloadDialog), with their Try again and Reload page actions.
metadata:
  purposes: feedback, config
  mentions: SocketReloadDialog, NetworkStatusNotice, NetworkReloadDialog, reloadDialog, notice, PanelHttpSettings, useSocketStatus, useSocketRetry, appendSocketStatus, useNetworkStatus, useNetworkRetry
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/web-panel — Connection prompts

| Export | Description |
|--------|-------------|
| `SocketReloadDialog` | The global "connection lost — try again / reload" prompt for sockets (opt in via `cfg.socket.reloadDialog`) `PanelApp` mounts automatically — see below. The hooks it reads, `useSocketStatus` and `useSocketRetry`, are imported from `@owlmeans/client-socket`, not from this package |
| `NetworkStatusNotice` | One non-blocking sonner warning toast while HTTP calls are being retried (opt in via `cfg.http.notice`); renders nothing itself |
| `NetworkReloadDialog` | The global "can't reach the server — try again / reload" prompt once HTTP retries ran out (opt in via `cfg.http.reloadDialog`). It reads `useNetworkStatus` / `useNetworkRetry` from `@owlmeans/client` |
| `PanelHttpSettings` (type) | `cfg.http`: `@owlmeans/api`'s `HttpClientSettings` (`retry`) + `@owlmeans/client`'s `NetworkStatusSettings` (`pollFailureLimit`, `pollOutageMs`) + `notice?`, `reloadDialog?` |

All three are mounted by `PanelApp` as siblings of the Router — exactly where `PanelCookieConsent`
lives, and for the same reason: a dialog mounted inside a route is torn down on every navigation.
None of them does anything unless an app opts in.

## Reload prompt — `SocketReloadDialog`

`makeContext` calls `appendSocketStatus` from `@owlmeans/client-socket` unconditionally. Opt in:

```typescript
cfg.socket = { reloadDialog: true }
```

Once any tracked `socketClientHelper.ws()`/`useWs()` connection in the app has exhausted its own retry
budget (`useSocketStatus() === 'lost'`), a global, blocking `AlertDialog` covers the screen — no Escape,
no outside click, two actions (a connection opened with `track: false` — a one-shot session socket
such as client-voice's live dictation — never reaches it):

- **"Try again"** (`data-socket-retry-action`) — `useSocketRetry().retry()` revives every lost
  connection (see the `client-socket` skill). The dialog stays up with the button disabled and
  reading "Reconnecting…" while they retry, closes once the aggregate is `'online'`, and offers
  both buttons again if it falls back to `'lost'`.
- **"Reload page"** (`data-socket-reload-action`) — `window.location.reload()`, the fallback that
  always works.

The status service also retries by itself when the tab becomes visible, the window gains focus or
the browser comes back online, so a socket that died in a background tab is usually back before
anyone presses anything — an open dialog shows "Reconnecting…" through that too. Strings are
lib-tier (`useI18nLib('socket', 'reload')`: `title`, `description`, `action`, `retry`,
`retrying`), 8 languages, under `src/components/socket/i18n/`.

Leave `cfg.socket.reloadDialog` unset (or `false`) for an app that would rather show its own
inline "reconnecting…" state — `useSocketStatus()` from `@owlmeans/client-socket` serves that,
independent of the dialog.

## HTTP calls — `NetworkStatusNotice` and `NetworkReloadDialog`

`@owlmeans/web-client`'s `makeContext` installs the browser retry policy and the network status
service (`appendNetworkStatus`), so every panel app reports into it; the visuals are opt-in:

```typescript
cfg.http = { ...cfg.http, notice: true, reloadDialog: true }
```

- **The notice** — while `useNetworkStatus() === 'unstable'` it keeps ONE `toast.warning`
  (`id: 'network-unstable'`, `duration: Infinity`) whose content element carries `data-network-notice`
  and `data-network-cause`, worded by `useNetworkCause()`: `retrying` — "… Retrying…" (calls are being
  repeated); `failed` — "… your last action may not have gone through. Check it before trying again."
  (a call lost its connection and was NOT repeated — never "Retrying…"); `waiting` — "… Waiting for
  it to recover…" (a poll was skipped, the browser went `offline`). Every report updates that toast in place. On `'online'` or
  `'lost'` it is dismissed, but never sooner than 3 s after it first appeared. It only drives
  `toast` — the layout's single `Toaster` renders it (a toast raised before the `Toaster` mounts is
  replayed to it).
- **The dialog** — on `useNetworkStatus() === 'lost'` (retries exhausted, or polls failing past
  `pollFailureLimit` and `pollOutageMs`) a non-dismissible `AlertDialog` (`data-network-reload-dialog`)
  says "Can't reach the server", with **"Try again"** (`data-network-retry-action`,
  `useNetworkRetry().retry()`: busy and reading "Retrying…" until the next answer settles it, both
  buttons back if that fails too) and **"Reload page"** (`data-network-reload-action`).
- **Two dialogs never stack.** While the socket dialog is open (`cfg.socket.reloadDialog` on and the
  socket aggregate `'lost'`, or reconnecting after its own Try again), the network dialog stays
  closed and opens once the socket one is gone, if the network is still `'lost'`.
- Footer actions are 44px tall on a coarse pointer or below 768px (the shared `AlertDialogFooter`).
- Strings are lib-tier `network` (`useI18nLib('network', 'notice')`: `unstable`;
  `useI18nLib('network', 'reload')`: `title`, `description`, `action`, `retry`, `retrying`), 8
  languages, under `src/components/network/i18n/`.

Tests: `tests/network-dialog.spec.ts` drives the real status service from the harness route
`/network` (`?http=0` is the opt-out case).
