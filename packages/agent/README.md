# @owlmeans/agent

Context-aware LLM agents over the LangGraph functional API, and resumable pipelines over a
checkpointed LangGraph `StateGraph`, with pluggable memory and storage-independent persistence.

Contracts live in [`@owlmeans/agent-common`](../agent-common); LangGraph and LangChain core are
**peer** dependencies.

## Installation

```bash
bun add @owlmeans/agent@^0.2.6-alpha.0
```

Install the peers `@langchain/core`, `@langchain/langgraph` and `@langchain/langgraph-checkpoint`
alongside it.

## Building an agent

```ts
import { makeAgentModel } from '@owlmeans/agent'

const agent = makeAgentModel({
  exec,                      // an @owlmeans/llm Execution — its prompt policy is the persona
  tools,                     // { [name]: StructuredToolInterface }
  context: [projectBrief],   // run context; lands in PromptBlock.Context, the project message
})

const result = await agent.invoke('rename the dashboard header')
```

Or through the context service, which pre-attaches the plugins registered on it:

```ts
import { appendAgentsService } from '@owlmeans/agent'

appendAgentsService(context, { conversations, plugins: [summarizePlugin({ store })] })
const agent = context.agents().agent({ exec, tools })
```

## Images and PDFs

The opening may carry `@owlmeans/llm` media parts; the run is answered by the first rung of the
model's ladder whose config declares `vision` (`documents` for a PDF), and each round is spelled in
that provider's own form before it is cache-marked. No rung accepting the media, or a request over
the provider's limits, is refused before the run starts.

```ts
import { HumanMessage } from '@langchain/core/messages'
import { mediaHelper } from '@owlmeans/llm'

await agent.invoke(new HumanMessage({
  content: [mediaHelper.text('Rebuild this layout.'), mediaHelper.image(screenshot, 'image/png')],
}))
```

A tool result is always text — a binary part a tool returns reaches the model as a placeholder. A
tool that needs a model to see something makes its own media call and returns what it saw.

## Plugins

`AgentPlugin` is the optional-capability seam: a plugin may contribute what the agent knows
(`context`), what it can do (`tools`), watch it work (`onTurn`), and act when it stops (`onFinish`).

| Plugin | What it adds |
|---|---|
| `summarizePlugin` | Compacts each finished run into `summary` + `advice`, and replays the last few on the way in |
| `memoryGraphPlugin` | Durable notes filed by subsystem, with links — index injected, content pulled by tool |
| `memoryEventsPlugin` | A bounded, ordered record of what happened |

Both memory plugins also export a plain API (`makeMemoryGraphApi`, `makeMemoryEventsApi`) usable
with no agent at all, so a pipeline helper writes to the same store an agent reads.

## Things worth knowing before you change it

**Contributed context goes to `PromptBlock.Context` and nowhere else.** It travels in the project
message after the system, so the system region — role, skills, packages — stays byte-identical for
every run of a persona. Run material anywhere in the system invalidates the prefix every call
sharing that persona pays for. Each round caches the opening (`loopCache` of the model's provider
plugin) and lets the growing conversation be read back from the round before.

**`toolHelper.safeInvokeTool` must never throw.** A rejected LangGraph task aborts the whole superstep: every
sibling tool call in the same parallel batch dies with it, discarding work they had already
finished. A tool failure comes back as `{ error }` the model can read and correct.

**Resolution is by `tool.name`, not by map key.** `bindTools` advertises the tool's own name, so a
map keyed by a local variable silently loses any tool whose two names drifted apart — advertised,
callable, and permanently "not found".

**`autoFinish: false` when something runs after the agent.** A compaction written before a
validation or build pass describes a state that did not survive it, so its "what to do next" is
advice about a world that no longer exists. Call `result.run.finish(outcome)` once the real outcome
is known; it is idempotent.

**Plugin failures never fail a run.** Contributing, per-turn work and finalization are all
swallowed with a warning. Memory is an enhancement; losing it costs context, throwing costs the work.

**Ports, not resources.** `ConversationStore` and friends are narrow interfaces a consumer
implements. An unbound port is not an error — the plugin that needs it becomes a no-op.

**Give the compaction call a `runName` your application filters.** Every model call carrying a
purpose is streamed to the client, so without it the summary of a run types itself out in the
user's view of that run, right after it finished.

**No LangGraph checkpointer for an agent run.** `makeAgentModel` creates its `entrypoint` inside
`invoke()` with no checkpointer: a tool loop is not a resumable unit, because its tool results are
side effects already applied to the world. What is resumable is a pipeline — `makePipeline` runs a
checkpointed `StateGraph` (`makeCheckpointSaver(store)` over the `CheckpointStore` port) — and an
agent run belongs inside one of its steps.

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
