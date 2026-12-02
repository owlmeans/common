# @owlmeans/llm

LLM inference runtime for OwlMeans applications: a resilient four-method model over any
LangChain chat model, a provider-plugin layer, a model factory service, and an execution
abstraction that resolves models from an inheritable policy.

## Overview

- **Model** — `ask` / `talk` / `invoke` / `request` with streaming under connection and progress deadlines,
  retry with an escalating output budget, schema validation and coercion, observability
  and full diagnostics when a call returns nothing usable
- **Plugins** — everything provider-specific (client construction, retry refinement,
  structured-output mode, `tool_choice` spelling, prompt caching, fatal-error rules) lives
  in a replaceable `LlmPlugin`; Anthropic, OpenAI and OpenAI-compatible ship built in
- **Service** — `LlmService` builds and memoizes models from a config list, with preset
  inheritance and a stronger `fallback` model attached for retry escalation
- **Execution** — frozen, three-level (`Project` → `Task` → `Helper`) execution objects
  carrying a `ModelPolicy`, plus snapshot / restore / checkpoint for resumable workflows
- **Web search** — provider-hosted internet search (Anthropic, OpenAI, OpenRouter, Chat search
  models) with citations and sources, sent straight to the provider so no LLM proxy reroutes it

## Installation

```bash
bun add @owlmeans/llm@^0.2.6-alpha.0 @owlmeans/llm-common@^0.2.6-alpha.0
bun add @langchain/core @langchain/openai @langchain/anthropic   # peer dependencies
```

The `@langchain/*` packages are **peer dependencies** on purpose: model instances cross the
package boundary, and two copies of a class with protected members are nominally distinct
types. Your app must provide exactly one copy.

## Usage

### Resolve a model and talk to it

```typescript
import { makeLlmService, makeLlmModel } from '@owlmeans/llm'
import { ModelProvider } from '@owlmeans/llm-common'

const llm = makeLlmService({
  models: () => [{
    alias: 'analyst',
    provider: ModelProvider.Compatible,
    model: 'z-ai/glm-5.1',
    secret: process.env.OPENROUTER_SECRET!,
    baseUrl: 'https://openrouter.ai/api/v1',
    maxTokens: 8192,
    maxTokensCap: 32000,
    reasoning: { max_tokens: 1024 },
  }],
})

const model = makeLlmModel(
  { model: llm.getModel('analyst'), purpose: { type: 'analysis' } },
  spectator,          // any { log, captureNull? } sink
)

const text = await model.ask('Summarise this changelog', { action: 'summarise' })
const spec = await model.invoke('Describe the app', SpecSchema, { action: 'spec' })
```

### Drive it through an execution

An execution carries the policy, so a caller never picks a model by name:

```typescript
import { appendExecutionService, appendLlmService, DEFAULT_EFFORT } from '@owlmeans/llm'
import { ExecutionEffort } from '@owlmeans/llm-common'

appendLlmService(context, { models: () => configs })
appendExecutionService(context)

const root = context.executions().root({
  models: () => context.llm(),
  policy: { effort: DEFAULT_EFFORT },
  purpose: { type: 'ingest' },
})

// Refine downward — each step returns a NEW frozen object.
const task = context.executions().forTask(root, { phase: 'draft' })
const helper = context.executions().forHelper(task, { role: 'analyst', dedication: 'summary' })
// A hard sub-step runs on a stronger tier without touching the branch it came from:
const harder = context.executions().escalate(task, { effort: ExecutionEffort.High })
```

Resolution precedence in `executions().model(exec, role, override)`:
**roleOverride → modelOverride → effort tier → `LlmService.getModel`**.

### Persist and resume

```typescript
context.executions().use({
  onCheckpoint: async (state, _exec, key) => queue.put(key!, JSON.stringify(state)),
  onRestore: async key => JSON.parse(await queue.get(key)),
})

await context.executions().checkpoint(task, jobId)                 // JSON-safe, no collaborators
const resumed = context.executions().restore(state, { models: () => context.llm() })
```

### Search the web

```typescript
const answer = await llm.webSearch('analyst').search('What changed in the latest Bun release?', {
  maxUses: 2, contextSize: 'low', allowedDomains: ['bun.com'],
})
answer.text       // Markdown answer
answer.citations  // [{ url, title, quote, start, end }]
answer.sources    // every page consulted
```

The alias resolves like `getModel`. Anthropic configs use the Messages API web search tool,
OpenAI configs the Responses API `web_search` tool, a compatible config on OpenRouter the
`openrouter:web_search` server tool, and one on `api.openai.com` / `api.perplexity.ai` a Chat
search model (`webSearch.dialect` overrides the choice; an unknown host is refused rather than
answered unsearched). Each search is one direct request to the provider — never through
`llmTransportRegistry` or an SDK client — so an installed LLM proxy cannot reroute it. A domain
bound is enforced on the result even when a provider's filter leaks.

### Show it pictures and PDFs

```typescript
import { HumanMessage } from '@langchain/core/messages'
import { mediaHelper } from '@owlmeans/llm'

if (executions.capabilities(helper).vision) {            // what the model that will answer accepts
  const answer = await makeLlmModel(helper, spectator).ask([new HumanMessage({ content: [
    mediaHelper.text('What does this sketch show?'),
    mediaHelper.image(bytes, 'image/png'),               // png, jpeg, gif, webp — checked, never resized
    mediaHelper.document(pdfBytes, { name: 'brief.pdf' }),
  ] })], { action: 'read-sketch' })
}
```

A part is provider-neutral; the rung's plugin spells it for Anthropic, the OpenAI Responses API,
chat completions or a compatible endpoint before the request leaves. A model accepts media only
when its config says so (`ModelConfig.vision`, `documents`): a call carrying media runs on the
rungs that do and is refused (`LlmMediaUnsupportedError`) when none does. Traces store a
`{ type, mime, bytes, sha256 }` placeholder, never the payload.

### Fit text into a token budget

```typescript
import { tokenBudgetHelper } from '@owlmeans/llm/tokens'

const brief = tokenBudgetHelper.fit([
  { id: 'prompt', text: prompt, priority: 10 },
  { id: 'spec.md', text: spec, priority: 5, minTokens: 200 },
], 80_000)
brief.text            // what fitted, in input order; trimmed parts end in an omission marker
brief.trimmed         // ['spec.md'] …
```

### Add a provider

```typescript
import { llmPluginRegistry, openAiFamily } from '@owlmeans/llm'
import { StructuredMode } from '@owlmeans/llm-common'

llmPluginRegistry.register({
  ...openAiFamily,                       // shares owns/refine/toolChoice/responseFormat
  type: 'my-gateway',
  structuredMode: config => config.structuredOutput === true ? StructuredMode.Native : StructuredMode.Tool,
  build: ({ config, secret, callbacks }) => new ChatOpenAI({ /* … */ }),
})
```

Registration order matters for instance-based lookup (a refined model that lost its config
metadata): the first plugin whose `owns` matches wins, so the conservative member of a
client family must be registered first.

## API

### Model

| Method | Returns | Use for |
|--------|---------|---------|
| `ask(input, options)` | `string` | Plain text. |
| `talk(input, options)` | `AIMessage` | The raw message (tool calls, metadata). |
| `invoke(input, schema, options)` | `T` | A schema-validated object. |
| `request(input, schema, options)` | `AIMessage` | A message whose `content` is the validated JSON. |

Shared options: `action` (run name + spectator label), `ref` (out-of-band result +
spectator entry), `filter` (reject a result and force a retry), `stable` (how many lead
messages repeat across calls — one cache breakpoint closes them), `cacheMax` (the request's
breakpoint budget), `focus` (the package documentation this call uses), `skills` (per-call
skills, sent in the uncached tail), `temperature` (`invoke` only).

`ask` and `invoke` also take `tools` (`LlmCallTools`): read-only look tools the call may use before
it answers, stop tools that end it with a caller-supplied value (a "keep" verdict), a round budget.
The rounds run inside each attempt, so retries, fallbacks, `filter`/`guide` and cache marks all keep
working; a retry carries what was looked up, and `ref.conversation` holds the successful attempt for a
later call to continue. Without `tools` a call sends exactly what it always did.

### Resilience built into every call

| Problem | What the package does |
|---------|-----------------------|
| Provider accepts the request and never streams | Independent connection deadline rejects stream creation or reads and aborts the SDK; late values and cleanup cannot delay the retry — `ModelConfig.streamTimeout` (3 min of silence) |
| A long call looks like a dead one | Every byte the attempt's client receives (keepalives, pings, SSE comments) re-arms the connection deadline; a progress deadline, re-armed by content only, ends a connection kept alive with nothing behind it — `ModelConfig.progressTimeout` (10 min); both are retried without climbing |
| An OpenAI stream drops in the middle of a long answer | On the direct route a call at effort `high` or above runs in background mode: the response is polled, a dropped stream completed after its last event (resumed, or from the stored response once it finished), an abandoned response cancelled — `ModelConfig.background` |
| Duplicate final SSE chunk corrupts tool-call arguments | After the first non-empty `finish_reason` only usage-only chunks are delivered (a bounded drain, so Chat Completions' trailing usage is still billed) |
| Reasoning eats the whole output budget | A retry after a null, empty or unparseable answer or a filter refusal doubles `maxTokens` toward `maxTokensCap` **and** shrinks an absolute reasoning cap; a schema refusal, a stall or a transport error is asked again at the same budget |
| A weak cheap model keeps failing | Walks the `ModelConfig.fallback` chain, `FALLBACK_AFTER_ATTEMPTS` attempts per rung; a rung may be another provider, called in its own dialect |
| The same model keeps giving the same weak answer | Climbs `ModelConfig.effort` one level per budget-fixable failure on the rung, up to the model's ceiling; a `TemperatureFactory` request climbs it too |
| OpenAI's non-strict `json_schema` hides `required`, lengths, counts, bounds, `pattern`, `format` | The OpenAI family sends a copy of the schema stating them in each node's `description`; Ajv validates the original |
| The model is not told why its answer failed the schema | A schema refusal no `guide` corrects gets a default correction: up to eight errors with paths, rules and the refused fragments |
| The same schema refusal comes back after a correction | The call moves to the next fallback rung; on the last it ends (`LlmRetryExceededError('repeated-refusal')`), or with `prune: true` returns the answer with the refused optional parts dropped, if the filter and the schema accept it |
| Model stringifies arrays / over-wraps scalars | `jsonHelper.coerceToSchema` reconciles the answer with the schema before validation |
| Model ignores the tool and answers in prose | `jsonHelper.parseJsonContent` salvages JSON from fences and surrounding text; a call with `tools` asks again with the output tool pinned by name |
| Parallel tool calls stream without their arguments (fragments with no usable position, seen through proxies) | `toolCallsHelper` rebuilds the calls from the provider's own record (`LlmPlugin.toolCallsOf`; OpenAI Responses: `response.completed`), else regroups the chunks — no call dropped, ids kept |
| A blank message poisons the request (Anthropic 400 `text content blocks must contain non-whitespace text`, typically an empty file read pasted into a prompt) | Whitespace-only text blocks are dropped before every call; blank tool results are stubbed to keep their `tool_use` pairing, and an all-blank input becomes one stub user message |
| Nothing usable came back | `NullCapture` — request, response, token accounting and finish reason, to the spectator |
| An error no retry can fix | `retryHelper.registerFatalError` / `LlmPlugin.isFatal` abort the loop immediately |

### Helpers (usable alongside a model)

`retryHelper` (`withRetry`, `registerFatalError`, `isFatalError`) · `jsonHelper` (`parseJsonContent`,
`coerceToSchema`, `parseArguments`) · `toolCallsHelper` (`reconcile`, `messageOf`) · `cacheHelper` (`readCacheUsage`, `hasCacheActivity`, `withCacheTiers`) · `spectate` ·
`normalizeInput` · `resolveFallbacks` · `mediaHelper` (`image`, `document`, `text`, `isMedia`, `redact`,
`render`) · `capabilityHelper` (`of`, `fromConfigs`, `accepts`, `ladder`). Also exported from `@owlmeans/llm/helpers`.

### Media and capabilities

| Export | Use for |
|--------|---------|
| `ModelConfig.vision` / `documents` | The model accepts images / PDFs. Unset means it does not. |
| `ExecutionService.capabilities(exec, role?, override?)` · `LlmModel.capabilities()` · `LlmService.capabilities(alias, override?)` | `ModelCapabilities { vision, documents, rungs }` of the model that will answer — role overrides, model pins and fallbacks included. |
| `mediaHelper.image(data, mime)` · `.document(data, { mime?, name? })` · `.text(text)` | Neutral content parts from bytes, base64 or a data URL; `createMediaHelper(limits)` narrows the limits. |
| `LlmMediaTypeError` · `LlmMediaLimitError` · `LlmMediaUnsupportedError` | A type or signature refused, a documented size or count exceeded, no rung that accepts the media — all fatal. |

### Token budgets (`@owlmeans/llm/tokens`)

`tokenBudgetHelper.count(text)` (o200k) · `.estimate(text)` (no tokenizer) · `.within(text, budget)` ·
`.fit(parts, budget, { separator?, marker? })` → `{ text, tokens, parts, kept, trimmed, dropped }`. A
subpath of its own, so the tokenizer tables load only where they are used.

Everything under `src/utils/` is library-private and deliberately not exported.

### Web search

| Export | Use for |
|--------|---------|
| `LlmService.webSearch(alias, override?)` | A `WebSearch` on that alias's resolved config. |
| `makeWebSearch({ alias, config, secret, plugin, fetch? })` | The same, built by hand (`fetch` replaces `globalThis.fetch`). |
| `WebSearch.search(input, options?)` | `{ text, citations, sources, queries, searches, usage, provider, model, dialect, errors }`. Options: `maxUses`, `maxResults`, `contextSize`, `allowedDomains` / `blockedDomains`, `location`, `instructions`, `maxTokens`, `timeout`, `retries`, `signal`, `action`, `spectator`. |
| `ModelConfig.webSearch` | `{ dialect?, tool?, engine? }` — force a dialect, pick the Anthropic tool version or the OpenRouter engine. |
| `LlmPlugin.search` | A provider's dialect; a plugin without one cannot search (`LlmSearchUnsupportedError`). |
| `LlmSearchError`, `LlmSearchTimeoutError`, `LlmSearchUnsupportedError` | A provider failure (`status`, `code`, redacted `detail`); an attempt that ran out its deadline and its dialect declared final — the delegated performer's silence (fatal, never raised by an HTTP dialect); a config or option no dialect can run (fatal). |

### Plugins

Exported from `@owlmeans/llm/plugins` as well as the root: `llmPluginRegistry` (the registry —
`plugins`, `register`, `resolvePlugin`, `pluginOf`, `pluginFor`, `effortSupportOf`),
`anthropicSupportHelper`, `anthropicPlugin`, `openAiPlugin`, `compatiblePlugin`, `openAiFamily`.

## Tests

```bash
bun test ./tests
```

Offline specs always run. The live specs (`tests/model.spec.ts`, `tests/search-live.spec.ts`,
`tests/media-live.spec.ts`) are gated: set `ANTHROPIC_SECRET`, `OPENAI_SECRET` and/or `OPENROUTER_SECRET` (optionally
`OPENROUTER_URL`) in the repo root `.env`. With none set they self-skip with a printed reason —
never a failure. `tests/tool-golden.ts` holds the recorded requests of calls without `tools`: never
re-record it to make a change pass.

## Depends On

- `@owlmeans/llm-common` — serializable contracts
- `@owlmeans/context` — service registration
- `@owlmeans/error` — `ResilientError` family
- `@owlmeans/basic-ids` — diagnostic ids
- `ajv` — schema validation
- `gpt-tokenizer` — o200k token counts (`./tokens`) · `@noble/hashes` — trace digests of media
- peer `@langchain/core`, `@langchain/openai`, `@langchain/anthropic`

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.6-alpha.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
