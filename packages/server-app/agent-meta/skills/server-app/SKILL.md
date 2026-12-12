---
name: server-app
description: Build OwlMeans server applications from immutable entrypoint protocol declarations. Use when starting a server, binding endpoint implementations, configuring services, registering server entrypoints, or deciding how outgoing service calls retry.
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# Server application entrypoints

**Install:** `bun add @owlmeans/server-app@^0.2.8-rc.0`

Declare routes and request/response contracts in a shared package with `protocol()` or
`openProtocol()`. A server package supplies local implementations with `bind()` and `handlers()`;
it never changes a shared declaration by alias.

```ts
import { bind, entrypoints, handlers } from '@owlmeans/server-app'
import { projectProtocols } from 'project-common'
import { createProject } from './app/project.js'

const api = handlers<Context>()

export const serverBindings = [
  ...entrypoints,
  bind(projectProtocols.base),
  bind(projectProtocols.create, api.body(projectProtocols.create, createProject)),
]
```

`handlers<Context>().body`, `.params` and `.request` infer request sections and response values
from the declaration. Use `.request` for a transport-level handler that needs the complete request
boundary.

## Rules

- Keep `protocol()` declarations in the common package shared by callers and servers.
- Bind parent/group declarations as well as leaves; parents establish inherited paths and access.
- Use direct protocol references in `context.entrypoint(protocol)`; do not supply a caller-side
  response generic.
- Model validation belongs in `contract()` with `typed()` or `schema()`, not in a wrapper around a
  handler.
- `entrypoints` contains framework registrations. Add local entrypoints to a new array and register
  that array during context initialization.

`makeContext` installs `appendApiRetry(context, SERVER_RETRY_POLICY)` after `appendApiClient`: an
outgoing service call is repeated (twice, 200 ms → 400 ms) only when it provably never left — a
refused connect, a failed lookup that may resolve — never a dropped connection, a timeout, an answer
(any status) or `ENOTFOUND`. A
signed request is resent identical. `cfg.http.retry` (`false` or a `RetryPolicy`) overrides it; the
`api` skill's `retry` part has the rules.

`holdApiPort`, `config`, `sservice`, `service`, `AppType` and the context bootstrap exports remain
available from this package for process wiring. A streamed upload route's handler reads its body with
`streamedBody(request)` (`StreamedBody`, refusals `StreamBodyTooLargeError` 413 and
`StreamBodyAbortedError` 400), re-exported from `@owlmeans/server-api` (`/server-api`).
