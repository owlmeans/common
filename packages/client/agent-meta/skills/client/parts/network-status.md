---
name: network-status
description: The network status of an app's HTTP calls — the online/unstable/lost state the API client reports into, retry() and its pollers, the poll thresholds, the browser events, and the hooks a notice or a reload prompt reads.
metadata:
  purposes: feedback, state, client-api, dialog
  mentions: appendNetworkStatus, createNetworkStatusService, NetworkStatusService, useNetworkStatus, useNetworkCause, NetworkCause, useNetworkRetry, useNetworkRetryEffect, NetworkState, NetworkStatusSettings, API_NETWORK_STATUS, networkStatus
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/client — network status

`appendNetworkStatus(ctx)` registers a lazy `NetworkStatusService` under `API_NETWORK_STATUS`
(`@owlmeans/api`) and adds `ctx.networkStatus()`; idempotent. `@owlmeans/web-client`'s `makeContext`
calls it, together with `appendApiRetry(ctx, BROWSER_RETRY_POLICY)`. The API client reports into it
(see the `api` skill's `retry` part); an app never reports by hand. Without it nothing is reported.

## States

| Report | State |
|---|---|
| `reportRetry`, the browser's `offline` event | `online` → `unstable` (never lowers `lost`) |
| `reportFailure` | `unstable`, or stays `lost` |
| `reportExhausted` | `lost` |
| `reportPollFailure` | `unstable`; `lost` once `pollFailureLimit` (3) consecutive failures AND `pollOutageMs` (30 s) since the first |
| `reportAnswer` (any answer, refusals and gateway 5xx included) | `online`, poll counters reset |

**The cause** (`NetworkCause`, `cause()`, `useNetworkCause()`) says why it is not `online` — the worst
since the last answer: `waiting` (a skipped poll, `offline`) < `retrying` (`reportRetry`) < `failed`
(`reportFailure`: an action lost its connection and was not repeated). `null` while `online`.

The thresholds come from `cfg.http` (`NetworkStatusSettings { pollFailureLimit?, pollOutageMs? }`),
so a 1 s poll cannot turn a 3-second blip into `lost`. Reports after `pagehide`/`beforeunload` are
ignored (aborted requests of a page being left); `pageshow` re-arms, and `beforeunload` re-arms on its
own after 10 s if the page stayed.

## retry()

The "Try again" of a reload prompt, and the browser's `online` event:

- With `onRetry` listeners (pollers): every listener runs; a `lost` state stays `lost` with
  `retrying: true` until the next report settles it, or 15 s pass (`NETWORK_RETRY_WINDOW_MS`).
- Without listeners nothing is left to ask: `online` at once, counters reset.

## Hooks

| Hook | Answers |
|---|---|
| `useNetworkStatus()` | `NetworkState`; `online` while the context has no status or is not initialized |
| `useNetworkCause()` | `NetworkCause \| null` — what a notice words itself by |
| `useNetworkRetry()` | `{ retry, retrying }` — keep the button busy while `retrying` |
| `useNetworkRetryEffect(cb)` | runs the latest `cb` on every retry — a poller re-reads at once |

The hooks wait for `ctx.waitForInitialized()` instead of throwing, so a component rendered beside
the router mounts safely. Every browser global is guarded: the service runs unchanged in Bun or Node.

A poller marks its ticks `poll: true` (one attempt, failures reported as skipped polls) and
subscribes `useNetworkRetryEffect` to refresh on "Try again".
