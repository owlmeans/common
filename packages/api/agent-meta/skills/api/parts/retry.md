---
name: retry
description: The API client's retry engine — policies, which connection failures are retried and when, backoff, signed requests, per-call retry/poll overrides, and the network status it reports into.
metadata:
  purposes: client-api, server-api, feedback, config
  mentions: appendApiRetry, apiRetryHelper, BROWSER_RETRY_POLICY, SERVER_RETRY_POLICY, API_NETWORK_STATUS, NetworkStatusReporter, RetryPolicy, HttpClientSettings, RequestRetryOptions, ApiNetworkError, ApiUnavailableError
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/api — retry

`ApiClient.handler` runs each call in a loop around `axios.request`. The policy is read once per call:
the request's `retry` first, then `cfg.http.retry` (`HttpClientSettings`), else none — no policy means
one attempt, exactly the behaviour before retries existed (only the failure type is new).

**The rule: only a failure that cannot have done anything twice is retried — a failed CONNECTION.**
Anything a server sent (a 5xx, a 429, a 408, a gateway's 502/503/504, `Retry-After` or not) is an
answer and final. No idempotency keys: the method and the failure decide.

| Policy | Retries | Delays | Installed by |
|---|---|---|---|
| `BROWSER_RETRY_POLICY` | 3 (4 attempts) | 1 s → 2 s → 4 s, cap 8 s, ±20 % | `@owlmeans/web-client` `makeContext` |
| `SERVER_RETRY_POLICY` | 2 | 200 ms → 400 ms, cap 1 s; provably-unsent failures only (`unsentOnly`) | `@owlmeans/server-app` `makeContext` |
| none | 0 | — | everything else (`makeClientContext`, `viable-sdk`) |

`appendApiRetry(ctx, policy)` sets `cfg.http.retry` only when it is unset, so the app's own
`http: { retry: false | RetryPolicy }` wins.

## What is retried

| Outcome | Classified | Retried (within the policy) |
|---|---|---|
| The request never left: `ECONNREFUSED`, `ConnectionRefused`, `EHOSTUNREACH`, `ENETUNREACH`, `EAI_AGAIN`, `UND_ERR_CONNECT_TIMEOUT` (`UNSENT_CODES`) | network, unsent | any method |
| The connection dropped: `ERR_NETWORK`, `ECONNRESET`, `EPIPE`, `UND_ERR_SOCKET`, `ConnectionClosed` (`DROPPED_CODES`) | network | safe methods only (`GET`/`HEAD`/`OPTIONS`, `SAFE_METHODS`), never under `unsentOnly` |
| A timeout: `ECONNABORTED` "timeout of…", `ETIMEDOUT`, `UND_ERR_HEADERS_TIMEOUT` (`TIMEOUT_CODES`) | timeout — the caller's verdict | never; reported as nothing |
| `ENOTFOUND` | network, not transient | never |
| Any answer, any status | an answer | never |
| `ERR_CANCELED`, "Request aborted" (navigation) | canceled | never; rethrown raw |

A browser reports every lost connection as `ERR_NETWORK`, so in a browser only safe calls repeat;
`POST`/`PUT`/`PATCH`/`DELETE` are sent once unless the caller vouches (`retry: true` or
`retry: { idempotent: true }`). `retry: { retries }` changes the count. A binary body (Blob, stream,
bytes) and `poll: true` get no retries. A request signed under `BED255_AUTH_SCHEME` is resent only when
provably unsent, with the identical axios config (same signature, same nonce — claimed only once the
receiver authorizes it).

Backoff is truncated exponential (`minDelay · factor^attempt`, capped at `maxDelay`) with ±`jitter`.
`request.signal` aborts a sleep with a `CanceledError`. The token-refresh header and 401 handling run on
the answer.

A connection failure rejects with `ApiNetworkError` (`api:network:<CODE>`, `code`, `cause`, `attempts`,
`skipped` for a poll). An infrastructure 408/502/503/504 with no app marker rejects with
`ApiUnavailableError` (`api:client:status:<n>`) — typed for phrasing and quiet poll skips, never retried.

## Logging

Each retry logs `debug` (`method`, `path` without query, `code`, `attempt`, `delay`); a backend logs it
as `warn` throttled per alias (`logThrottle`). Running out logs one `warn`. Bodies, headers and query
strings are never logged.

## The network status reporter

The loop reports into the service registered under `API_NETWORK_STATUS`, when there is one
(`@owlmeans/client`'s `appendNetworkStatus`; the lookup tolerates a lazy, uninitialized service and a
reporter that throws). Only a failed connection is a failure; `retry: false` reports nothing.

| Member | Called when |
|---|---|
| `reportRetry(failure)` | a failed connection is about to be retried |
| `reportFailure(failure)` | a failed connection the rules do not retry (a POST that may have gone through) |
| `reportExhausted(failure)` | at least one retry was allowed and all were spent |
| `reportPollFailure(failure)` | a `poll: true` call lost its connection |
| `reportAnswer(alias)` | any answer — success, refusal, a gateway 503: the connection works |

A timeout or an abort is reported as nothing. `NetworkFailure` is `{ alias, reason: 'network', code? }`.
