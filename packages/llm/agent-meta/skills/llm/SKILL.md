---
name: llm
description: How to use @owlmeans/llm — the LLM inference runtime (four-method model, look tools inside one ask/invoke call, provider plugins, model factory service, policy-driven execution abstraction, the prompt/skill composition service, image and PDF parts with the models' vision/documents capabilities, and token budgets). Auto-invoked when importing the model, an LlmPlugin, the LlmService, the execution service, the prompt service, LlmCallTools, toolCallsHelper, actionProtocolHelper, spectate, mediaHelper or tokenBudgetHelper.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/llm

**Layer:** Core
**Install:** `"@owlmeans/llm": "^0.2.8"` in `dependencies` (plus the `@langchain/*` peers)

The inference runtime. Everything provider-specific is a **plugin**; the model itself only owns the
provider-independent parts (streaming discipline, retries, validation, observability). Serializable
contracts live in `@owlmeans/llm-common`. `src/helpers/` is exported — functions a **consumer** may
use alongside a model; `src/utils/` is internal and **never exported** (a spec that needs one imports
it from `../src/utils/…`). Decide the side before placing a function, and never export a `utils/`
symbol "because a test needs it".

## Key Exports

| Export | Description |
|--------|-------------|
| `makeLlmModel({ model, purpose, prompt?, prompts?, files?, utility?, results?, retries?, prune?, … }, spectator)` | The four-method model: `ask` / `talk` / `invoke(input, schema, opts)` / `request`. `model` is an already-resolved `BaseChatModel`. `prune: true` lets an `invoke` about to end on a schema refusal return its answer with the optional parts the schema refused dropped (`retries` part). |
| `LlmCallOptions { action, stable?, cacheMax?, focus?, skills?, escalation?, fatal? }` · `schemaPlacement?: 'native' \| 'tail'` (`invoke`/`request`) | Per call: `stable` = how many lead messages repeat across calls (one breakpoint closes them; default 0), `cacheMax` = the breakpoint budget (≤ 4), `focus` = a `PromptFocus` over the execution's, `skills` = per-call skills in the uncached Tail, `'tail'` = the schema text in the Tail behind a constant format. There is no `useCache`. |
| `tools?: LlmCallTools<T>` (`ask`/`invoke`) · `LlmStopTool<T>` · `LlmToolConversation` on `ref.conversation` · `DEFAULT_TOOL_ROUNDS` · `LlmPlugin.toolCalling` | Look tools inside ONE call: rounds within each attempt, stop tools ending it with a caller-supplied value, a round budget, a tool-less answer turn for `ask`, look-ups carried across retries, the conversation for a later call — see the `tools` part. Absent: the request is byte-identical. |
| `toolCallsHelper.{reconcile, messageOf}` · `LlmPlugin.toolCallsOf` · `jsonHelper.parseArguments` | A streamed completion's tool calls made whole: the provider's own record of them (OpenAI Responses: `response_metadata.output`) by call id, else the chunks regrouped — for every loop that concatenates `stream` chunks and reads `tool_calls`. |
| `makeLlmService(options, alias?)` · `appendLlmService(ctx, options, alias?)` · `llmServiceApi(options, self)` | Model factory/registry — `makeLlmService({ models: () => configs }).getModel(alias, override?)` resolves a `ModelConfig` by alias, memoized per alias+override. The `…Api` half omits `createService`, to compose into your own service (role accessors, domain helpers). |
| `makeExecutionService(alias?, options?)` · `appendExecutionService(ctx, alias?, options?)` · `executionServiceApi(options, self)` | Frozen 3-level executions + policy resolution + snapshot/restore + advice + the results view (`withResults`), and the same composable half. |
| `makePromptService(options?, alias?)` · `appendPromptService(ctx, options?, alias?)` · `promptServiceApi(options, self)` | Skill registry + the composition plugin chain. Also at `@owlmeans/llm/prompt`. |
| `rolePlugin`, `skillsPlugin`, `resultsPlugin`, `contextPlugin`, `BUILT_IN_PROMPT_PLUGINS` | The built-in composition plugins. |
| `PromptContext.claim(key)` · `PromptComposeParams.utility` | Per-composition ownership of a key; a cheap model for one plugin-side call. |
| `promptRenderHelper.{renderSkill, sortSkills, joinChunks, compareAlias, prefixHash, regionOf}` · `cacheHelper.{readCacheUsage, hasCacheActivity, withCacheTiers}` | Deterministic rendering primitives — reuse them, never re-implement — and normalized prompt-cache accounting from a completion; `withCacheTiers` carries Anthropic's 1-hour write count into `input_token_details.cache_creation_1h`. |
| `llmPluginRegistry.{plugins, register, resolvePlugin, resolveFor, pluginOf, pluginFor}` | The provider-plugin registry. `resolveFor(model)` = the configured provider's plugin, else instance lookup — call it on the unbound model. Also at `@owlmeans/llm/plugins`. |
| `CacheDialect`, `CacheBoundary`, `OPENAI_EXPLICIT_CACHE_PREFIXES` | How a provider is told what to cache, the four boundaries of the layout, and the OpenAI families on explicit cache mode — see [[llm-prompt-caching]]. |
| `anthropicPlugin`, `openAiPlugin`, `compatiblePlugin`, `openAiFamily` | Built-in providers; `openAiFamily` is the shared OpenAI-client behaviour to spread into a new plugin. |
| `llmService.webSearch(alias, override?)` · `makeWebSearch({ alias, config, secret, plugin, fetch? })` · `WebSearchDialect` · `LlmSearchError`, `LlmSearchTimeoutError`, `LlmSearchUnsupportedError` | Provider-hosted web search: an answer with citations, sources and queries, straight to the provider unless its transport opted in (`search: true`). See the `web-search` part. |
| `llmTransportRegistry.{attach, detach, fetchFor, searchFetchFor}` · `LlmTransport { fetch, search? }` · `LlmFetch` | The transport seam: a package that knows another route to a provider's API (a proxy, a gateway) attaches a `fetch` per provider; the built-in plugins hand it to the SDK client they build (searches only under `search: true`). Nothing attached, nothing changes. Also at `@owlmeans/llm/plugins`. |
| `actionProtocolHelper` · `LlmPlugin.toolProtocol` · `ModelConfig.toolProtocol` | One `{ tool, args }` reply per round for a performer that binds no tools — `action-protocol` part. |
| `NO_SAMPLING_PREFIXES` / `anthropicSupportHelper.rejectsSampling(model)` · `RESPONSES_API_PREFIXES` / `usesResponsesApi(model)` | Which families reject which sampling parameters — see the table in the `providers` part. Consumers pin presets against them. |
| `llmPluginRegistry.effortSupportOf(config)` · `OPENAI_EFFORT_SUPPORT`, `OPENAI_HIDDEN_PROPERTY_NAMES`, `ANTHROPIC_MODEL_SUPPORT` / `anthropicSupportHelper.anthropicSupportOf(model)` · `REASONING_MIN_MAX_TOKENS` | Which `ModelConfig.effort` levels a model accepts, and the per-family Anthropic facts beside them — see "Fallback chains and provider effort" in the `presets` part. |
| `ThinkingOff`, `anthropicSupportHelper.thinkingOffFor(config)` · `anthropicSupportHelper.rejectsForcedTool(model)` | The Anthropic off switch a config sends (`disabled`, `between_tools`, or none), and whether a model refuses a pinned `tool_choice`. |
| `retryHelper.{withRetry, registerFatalError, isFatalError}` (`RetryOptions.next` may skip attempts ahead; a 429 waits a random 2–10 s and spends no attempt — `rateLimitHelper`, part retries), `spectate(spectator, callType, { memo?, attribution? })(input, message, action, retries, startedAt?, model?)`, `normalizeInput`, `jsonHelper.{parseJsonContent, coerceToSchema}`, `resolveFallbacks`, `PROVIDER_NEUTRAL_FIELDS` | Helpers usable alongside a model. `spectate`'s `model` is the ANSWERING rung's id, put on the entry only when known; a conversation's `memo` (a plain `Set<string>` per conversation) turns a repeated prompt message into a `fingerprint` reference and `attribution` passes through (a closed-schema sink declares both); `normalizeInput` copies the caller's messages, so preparing never edits them. Also at `@owlmeans/llm/helpers`. |
| `mediaHelper`, `capabilityHelper`, `capabilities()` on the execution service, model and LLM service, `LlmMedia*Error` | Checked, provider-neutral image/PDF parts; what the answering model accepts (`vision` / `documents`) — `media` part. |
| `tokenBudgetHelper` (`@owlmeans/llm/tokens`) · `TokenBudgetStatus` | o200k counts and a priority budget fit with omission markers — `tokens` part. |
| `LlmError`, `LlmModelError`, `LlmOutputRejection`, `LlmSchemaRejection`, `LlmMissconfiguredError`, `LlmPluginError`, `LlmRetryExceededError` | `ResilientError` family. `LlmModelError` is the RETRYABLE one; `LlmOutputRejection(reason, details)` is the one a `filter` throws to refuse an answer with details its `guide` reads; `LlmSchemaRejection` is a schema refusal (`validation-failed:`, every Ajv error on `details`); `LlmRetryExceededError` ends a call (`max-retries`, or `repeated-refusal`). |
| `executionPolicyHelper.{mergePrompt, mergeFocus, mergePolicy, resolveRole, effortPatch}`, `executionStateHelper.freezeResults` | Execution merge helpers; `mergePrompt` unions skills, takes the deepest role, unions `focus` lists (the deepest `late` wins) and merges `cacheTtl` objects key by key; `freezeResults` deep-freezes a results view. |
| `LlmNoticeKind` · `LlmSpectator.notice?(LlmSpectatorNotice)` | What happens inside a call's retry ladder (`rejected`, `stopped`, `pruned`, `resumed`) — best effort, never the model's content (`retries` part). |
| `ModelConfig.streamTimeout` / `progressTimeout` (also `LlmServiceOptions`) · `ModelConfig.background` | The two liveness deadlines of a stream, and OpenAI background mode on the direct route (unset = at effort `high`+, `true` = always, `false` = never) — `retries` and `providers` parts. |
| `LlmRefineParams.observe` · `LlmFetchObserver { wrap, resumed }` · `LlmStreamResume` | The per-attempt traffic observer a plugin's `refine` wraps the refined client's fetch with: its bytes keep the attempt alive, its first request arms the progress deadline, a resumed stream becomes a `resumed` notice. |
| `DEFAULT_MODEL_RETRIES`, `MODEL_STREAM_TIMEOUT_MS` (3 min connection deadline — re-armed by every byte), `MODEL_PROGRESS_TIMEOUT_MS` (10 min progress deadline — re-armed by content only), `FALLBACK_AFTER_ATTEMPTS`, `TEMPERATURE_PER_EFFORT_STEP`, `DEFAULT_EFFORT`, `EFFORT_TABLE`, `MAX_CACHE_BREAKPOINTS`, `MIN_CACHEABLE_TOKENS`, `DEFAULT_CACHE_TTL`, `PROJECT_CONTEXT_HEADER`, `TAIL_SCHEMA_INSTRUCTION`, `LLM_SERVICE`, `EXECUTION_SERVICE`, `PROMPT_SERVICE` | Tuning + aliases. |

## System prompts: a role and skills, never a hand-built message

`makeLlmModel` takes `prompt` (a `PromptInput`) and a `prompts` resolver. The prompt service
composes them into regions — the system message (role, skills, packages), a project message right
after it (results, context) and a Tail on the final message (per-call skills) — which the provider
plugin marks with cache breakpoints; a caller's own leading `SystemMessage` becomes `Context` in the
project message (in the system message when no persona was composed), so an unmigrated call site
still works. **Do not build a
persona as a `SystemMessage` in a helper** — declare it as `PromptPolicy.role` plus registered
skills, or the knowledge duplicates and the cache prefix stops being stable. Skills accumulate down
the execution chain (project → task → helper) and the deepest declared `role` wins (`executionPolicyHelper.mergePrompt`).
The regions, the four breakpoints and their lifetimes, `stable` / `focus` / tail schemas, tool-loop
caching, the provider facts behind them, and the plugin seams `claim(key)` / `utility`:
[[llm-prompt-caching]].

## Peer-dependency rule (langchain identity)

`@langchain/core`, `@langchain/openai` and `@langchain/anthropic` are **peer** dependencies: model
instances cross the package boundary, and two installed copies of a class with protected members are
nominally distinct types. A consumer must end up with exactly ONE copy of each — declare them at one
range and check no nested `node_modules` holds a second, or every model instance crossing a boundary
becomes a foreign type and `instanceof` starts lying.

## Resilience already handled — do not reimplement

Connection deadline re-armed by every byte (keepalives and pings included) · progress deadline re-armed by content only · OpenAI background mode on the direct route (polled, a dropped stream completed after its last event, cancelled when abandoned) · duplicate-final-chunk dedup · usage drain after `finish_reason` (at most 8
usage-only reads within 10 s — Chat Completions sends token counts last) · output-budget escalation and
reasoning-cap shrink on budget-fixable failures only · adaptive-thinking budget floor · fallback chain
across providers · effort climb per rung · reasoning budget floor · caller-seeded ladder position
(`escalation`) · the constraints a non-strict OpenAI `json_schema` hides stated in descriptions ·
default correction after a schema refusal · repeat stop (the same schema refusal after a correction
leaves the rung, or ends the call) · opt-in pruning · schema coercion · JSON salvage from prose ·
`NullCapture` diagnostics · fatal-error short-circuit · look-tool rounds (`tools`) run inside ONE
attempt, so every item above wraps a conversing call exactly as a plain one · parallel tool calls whose
streamed arguments were lost rebuilt from the provider's record (`toolCallsHelper`) · blank-content
sanitization (whitespace-only text blocks are dropped before every call
— a blank block, e.g. an empty file read pasted into a prompt, is otherwise a fatal Anthropic 400;
blank tool results are stubbed to keep their `tool_use` pairing). Details: package `README.md`.

## Depends On

- `@owlmeans/llm-common` · `@owlmeans/context` · `@owlmeans/error` · `@owlmeans/basic-ids` · `ajv`
- `@anthropic-ai/sdk` — runtime, for the `BadRequestError` the fatal-error rules are written around
- `gpt-tokenizer` (the `./tokens` subpath only) · `@noble/hashes` (trace digests of media)
- peer `@langchain/core`, `@langchain/openai`, `@langchain/anthropic`

## Related

- [[llm-common]] — the serializable contracts · [[llm-prompt-caching]] — prompt composition, block
  order and the cache invariants
- [[owlmeans-context]] — service registration · [[error]] — `ResilientError`

## Parts

| Part | Load it when |
|---|---|
| [providers](parts/providers.md) | adding or changing a provider plugin, OpenAI background mode, or an error that is retried when it should not be |
| [execution](parts/execution.md) | deriving executions, resolving a model by role or effort, passing a results view, or using the utility tier |
| [retries](parts/retries.md) | writing a retry or validation loop around model calls, guiding a refused answer into the next attempt (`guide`), a schema refusal that repeats, pruning (`prune`), ladder notices, or a call that hangs or retries too long |
| [tools](parts/tools.md) | giving one `ask` / `invoke` look tools, a stop verdict ("keep"), a round budget, or continuing its conversation in a later call |
| [action-protocol](parts/action-protocol.md) | putting tools to a performer that answers JSON but binds none (`toolProtocol: 'action'`), or reading and refusing its `{ tool, args }` replies |
| [presets](parts/presets.md) | writing or changing a model preset, a fallback rung or an effort level |
| [reasoning](parts/reasoning.md) | turning reasoning on or off for a role, or diagnosing an empty or reasoning-only completion |
| [media](parts/media.md) | sending images or PDFs, asking whether a model accepts them (`vision`, `documents`), a provider's media spelling, or a trace that must not carry a payload |
| [tokens](parts/tokens.md) | counting tokens, or fitting a prompt and documents into a token budget |
| [web-search](parts/web-search.md) | asking a provider to search the web (`webSearch`), adding a search dialect to a plugin, routing searches through a transport (`search: true`), or a search that came back unsourced, out of its domains, or through a proxy |
| [testing](parts/testing.md) | running or adding tests of this package |
