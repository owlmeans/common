import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages'
import type { AIMessageChunk, BaseMessage, BaseMessageLike, ToolCall } from '@langchain/core/messages'
import { addMessages, entrypoint, task } from '@langchain/langgraph'
import { createIdOfLength } from '@owlmeans/basic-ids'
import { makeFlowModel } from '@owlmeans/flow'
import type { FlowModel } from '@owlmeans/flow'
import { PromptRegion } from '@owlmeans/llm-common'
import { cacheHelper, llmPluginRegistry, mediaHelper, toolCallsHelper } from '@owlmeans/llm'
import type { ContentPart, HelperExecution, LlmLoopCacheHints, MediaPart, ModelInputItem } from '@owlmeans/llm'
import { logger } from '@owlmeans/log'
import {
  AgentRunStatus, AgentRunTransition, agentRunFlow, conversationFor,
} from '@owlmeans/agent-common'
import {
  AGENT_CALL_IDLE_MS, AGENT_INBOX_PREFIX, AGENT_STOP_INSTRUCTION, AGENT_STOP_SUMMARY_TIMEOUT_MS, AGENT_STOPPED_NOTE,
  AGENT_STOPPED_TOOL_RESULT, DEFAULT_ACTION, DEFAULT_ENTRYPOINT, DEFAULT_MAX_TURNS, DEFAULT_PLUGIN_ORDER,
} from './consts.js'
import { AgentCallDiscardedError, AgentLoopExhaustedError, AgentMissconfiguredError } from './errors.js'
import type {
  AgentIdleHook, AgentInbox, AgentInboxEntry, AgentModel, AgentOptions, AgentPlugin, AgentResult, AgentRun,
  AgentRunOutcome, AgentToolSet,
} from './types.js'
import { makeBusyWait } from './helpers/busy.js'
import { toolHelper } from './helpers/tools.js'
import { compactionHelper } from './helpers/compaction.js'
import { deadlineHelper } from './helpers/deadline.js'
import { streamHelper } from './helpers/stream.js'
import { loopMediaUtils } from './utils/media.js'
import type { AnsweringRung } from './utils/media/types.js'
import { AGENT_EXPIRED_NOTE, AGENT_EXPIRED_TOOL_RESULT, AGENT_IDLE_NUDGES } from './model/consts.js'
import { makeRungUtils } from './utils/rungs.js'

export * from './model/consts.js'

const log = logger('agent')

/**
 * A copy of the opening with the per-call tail after its payload — a string stays a string. The
 * opening itself stays in the transcript untouched; only the wire carries the tail.
 */
const withTail = (opening: BaseMessage, tail: string): BaseMessage[] => {
  if (opening.getType() !== 'human') {
    return [opening, new HumanMessage({ content: tail })]
  }
  const content = typeof opening.content === 'string'
    ? `${opening.content}\n\n${tail}`
    : [...opening.content, { type: 'text', text: tail }]

  return [new HumanMessage({
    content, id: opening.id, name: opening.name, additional_kwargs: opening.additional_kwargs,
  } as ConstructorParameters<typeof HumanMessage>[0])]
}

/**
 * The person's waiting messages as the ONE turn that carries them. Plain messages make the same text
 * turn they always did; a part an entry carries goes in after its words where the run's rung may be
 * handed it (`loopMediaUtils.admit`), and its fallback text where not.
 */
const inboxTurn = (
  waiting: ReadonlyArray<string | AgentInboxEntry>, rung: AnsweringRung, carried: readonly BaseMessage[],
): HumanMessage => {
  const media = waiting.flatMap(item => typeof item === 'string' ? [] : item.media ?? [])
  const admitted = media.length > 0 ? loopMediaUtils.admit(media.map(item => item.part), rung, carried) : []

  const pieces: Array<string | MediaPart> = [AGENT_INBOX_PREFIX]
  let at = 0
  for (const item of waiting) {
    if (typeof item === 'string') {
      pieces.push(item)
      continue
    }
    if (item.text.trim() !== '') {
      pieces.push(item.text)
    }
    for (const medium of item.media ?? []) {
      if (admitted[at++] === true) {
        pieces.push(medium.part)
      } else if (typeof medium.fallback === 'string' && medium.fallback.trim() !== '') {
        pieces.push(medium.fallback)
      }
    }
  }

  if (pieces.every(piece => typeof piece === 'string')) {
    return new HumanMessage({ content: pieces.join('\n\n') })
  }
  // Consecutive words are one text part; each part follows the words it came with.
  const content: ContentPart[] = []
  let words: string[] = []
  for (const piece of pieces) {
    if (typeof piece === 'string') {
      words.push(piece)
      continue
    }
    if (words.length > 0) {
      content.push(mediaHelper.text(words.join('\n\n')))
      words = []
    }
    content.push(piece)
  }
  if (words.length > 0) {
    content.push(mediaHelper.text(words.join('\n\n')))
  }

  return new HumanMessage({ content })
}

/** The answer to a tool call the loop did not run — the person stopped it, or the run met its deadline. */
const unrunResult = (toolCall: ToolCall, content: string = AGENT_STOPPED_TOOL_RESULT): ToolMessage => new ToolMessage({
  tool_call_id: toolCall.id!, name: toolCall.name, content, status: 'error',
})

/** The text of an answer without its tool calls — what is kept of a summary that asked for tools anyway. */
const textOnly = (message: AIMessage): AIMessage => new AIMessage({
  content: compactionHelper.messageText(message),
  ...(message.id != null ? { id: message.id } : {}),
  response_metadata: message.response_metadata,
  ...(message.usage_metadata != null ? { usage_metadata: message.usage_metadata } : {}),
})

/**
 * An OwlMeans agent over the LangGraph functional API.
 *
 * The loop is deliberately the plain one: ask the model, run whatever tools it asked for, feed the
 * results back, repeat until it stops asking.
 *
 * The `entrypoint` is created INSIDE `invoke()` and takes no checkpointer, and that is not for want
 * of one — `makePipeline` in this same package is a checkpointed `StateGraph`. **A ReAct run is not
 * a resumable unit.** Its state is an unbounded message list whose tool results are side effects
 * already applied to the world: re-entering a turn re-applies them, and the identity a functional
 * replay would key on is the positional call ordinal, which renumbers on any edit to the loop. What
 * IS resumable is a pipeline, whose steps are named, whose state is scalars, and whose side effects
 * are guarded per step — and an agent run belongs INSIDE one of those steps.
 *
 * So nothing survives a call here. What continuity a conversation has comes from plugins putting it
 * back into the prompt, not from the graph.
 */
export const makeAgentModel = (options: AgentOptions): AgentModel => {
  const {
    exec, tools, entrypoint: entrypointName = DEFAULT_ENTRYPOINT,
    maxTurns: turnLimit = DEFAULT_MAX_TURNS, autoFinish = true, spectate, readOnly, idleNudges = AGENT_IDLE_NUDGES,
  } = options

  const agentModel = options.agentModel ?? (exec as HelperExecution).model
  if (agentModel == null) {
    throw new AgentMissconfiguredError('model')
  }

  const conversation = options.conversation ?? conversationFor(exec.purpose)
  const prompts = options.prompts ?? exec.prompts
  const primaryProvider = options.provider ?? llmPluginRegistry.resolveFor(agentModel)
  const purpose = exec.purpose

  const registry: AgentPlugin[] = []
  const ordered = (): AgentPlugin[] => [...registry].sort((a, b) =>
    (a.order ?? DEFAULT_PLUGIN_ORDER) - (b.order ?? DEFAULT_PLUGIN_ORDER))

  /**
   * Seat by alias, keeping the original position.
   *
   * Registering the same plugin twice is a wiring accident, and the failure it causes — every
   * context block emitted twice — is silent and expensive rather than loud. The options list goes
   * through this same path, which is the whole point: a service composes its plugins ahead of an
   * agent's own precisely so the agent's can REPLACE one by alias, and a constructor that simply
   * spread the array made "replace" mean "run both".
   */
  const seat = (plugin: AgentPlugin): void => {
    const at = registry.findIndex(entry => entry.alias === plugin.alias)
    if (at < 0) {
      registry.push(plugin)
    } else {
      registry[at] = plugin
    }
  }

  for (const plugin of options.plugins ?? []) {
    seat(plugin)
  }

  /**
   * What a read-only run keeps of one contribution: the tools the caller's allowlist names, and — of a plugin's —
   * the ones the plugin declares read-only. Applied to EVERY contribution, so a plugin's writing tool never reaches
   * a run that must change nothing. Not read-only: the contribution itself, untouched.
   */
  const readable = (contribution: AgentToolSet, declared?: readonly string[]): AgentToolSet =>
    readOnly == null
      ? contribution
      : toolHelper.pick(contribution, [...(readOnly.tools ?? []), ...(declared ?? [])])

  const model: AgentModel = {
    conversation: () => conversation,

    use: seat,

    invoke: async (input, args = {}) => {
      const action = args.action ?? DEFAULT_ACTION
      const opening = typeof input === 'string' ? new HumanMessage({ content: input }) : input
      // Its text parts: an image or a PDF beside the words is not part of what was asked in words.
      const promptText = typeof input === 'string' ? input : compactionHelper.messageText(opening)

      // The run is answered by the first rung that accepts what the opening carries — the primary
      // unless it is blind to it — and refused before anything is asked when none does. Everything
      // provider-shaped below (tools, cache marks, media spelling, the billed id) is that rung's.
      const rung = loopMediaUtils.answering(agentModel, loopMediaUtils.needsOf([opening]))
      const answering = rung.model
      const provider = rung.index === 0 ? primaryProvider : llmPluginRegistry.resolveFor(answering)
      // The provider's request limits, checked before any plugin or prompt side call spends a request.
      loopMediaUtils.render([opening], rung)
      // Read at each check: the options' deadline may be one that moves.
      const expired = (): boolean => deadlineHelper.passed(deadlineHelper.earliest(
        typeof options.deadlineAt === 'function' ? options.deadlineAt() : options.deadlineAt, args.deadlineAt,
      ))

      const chain = ordered()
      const flow: FlowModel = await makeFlowModel(agentRunFlow)
      const run: AgentRun = {
        id: createIdOfLength(16), conversation, exec, flow, prompt: promptText, action,
      }
      flow.updatePayload({ runId: run.id, turn: 0 })

      // --- Prepared: everything the run needs to know and to do is collected here, once. -------
      flow.transit(AgentRunTransition.Prepare, true)

      const contributed: string[] = []
      let toolSet: AgentToolSet = readOnly == null ? { ...tools } : readable(tools)
      for (const plugin of chain) {
        try {
          const chunks = await plugin.context?.(run)
          for (const chunk of chunks ?? []) {
            if (chunk.trim() !== '') {
              contributed.push(chunk.trim())
            }
          }
          const extra = plugin.tools?.(run)
          if (extra != null) {
            toolSet = { ...toolSet, ...readable(extra, plugin.readOnly?.tools) }
          }
        } catch (e) {
          // A plugin that cannot contribute must not decide the run does not happen. Memory is an
          // enhancement; losing it costs context, and throwing here would cost the work.
          log.warn('Agent plugin failed to contribute', { plugin: plugin.alias, error: e })
        }
      }

      const context = [...(options.context ?? []), ...(args.context ?? []), ...contributed]

      // Composed ONCE, before the loop. `files` is passed so a prompt plugin that resolves
      // knowledge from disk works on an agent run and not only on a plain model call — the
      // omission of exactly this argument is what makes such plugins silently inert.
      const composed = prompts != null
        ? await prompts().compose(
          { ...exec.prompt, context },
          [],
          {
            model: answering, provider, purpose, files: exec.files, utility: options.utility, action,
            results: exec.results,
          },
        )
        : null
      // The opening of every round: the system (a persona, stable across runs), the project
      // message (this run's facts), and the caller's opening carrying the per-call tail. The system
      // goes out as real text — its cache blocks are the provider plugin's, never a stringified array.
      const system = composed != null ? composed.system ?? '' : context.join('\n\n')
      const head: BaseMessage[] = [
        ...(system !== '' ? [new SystemMessage(system)] : []),
        ...(composed?.project != null ? [new HumanMessage(composed.project)] : []),
      ]
      const hints: LlmLoopCacheHints = {
        system: composed?.blocks.filter(block => block.region === PromptRegion.System),
        ...(composed?.project != null ? { project: head.length - 1 } : {}),
        ...(composed != null ? { ttl: composed.cache.ttl } : {}),
      }
      const cached = composed?.cache.enabled !== false

      // The opening's rung answers until a call of it fails; then each fallback in turn, and the run stays on it.
      const rungs = makeRungUtils({ opening: rung, primaryProvider, fallbacks: options.fallbacks ?? [], tools: toolSet })

      const stop = args.stop
      const halted = (): boolean => stop?.aborted === true
      // A record, not a `let`: it is written inside the entrypoint closure and read after it.
      const turnsOf = (): number => typeof turnLimit === 'function' ? turnLimit() : turnLimit
      const loop = { stopped: false, expired: false, exhausted: false }

      // The caller's hook first, then the plugins' in their order; a read-only run asks no plugin.
      const idleHooks: Array<{ alias: string, hook: AgentIdleHook }> = [
        ...(options.onIdle != null ? [{ alias: 'options', hook: options.onIdle }] : []),
        ...(readOnly == null
          ? chain.flatMap(plugin => plugin.onIdle != null
            ? [{ alias: plugin.alias, hook: (idle: AgentRun, seen: readonly BaseMessage[]) => plugin.onIdle!(idle, seen) }]
            : [])
          : []),
      ]

      /** What the idle hooks re-ask the run with, joined — `null` when none has anything. A failing hook says nothing. */
      const idleText = async (messages: readonly BaseMessage[]): Promise<string | null> => {
        const texts: string[] = []
        for (const { alias, hook } of idleHooks) {
          try {
            const text = await hook(run, messages)
            if (typeof text === 'string' && text.trim() !== '') {
              texts.push(text.trim())
            }
          } catch (e) {
            log.warn('Agent idle hook failed', { hook: alias, error: e })
          }
        }

        return texts.length > 0 ? texts.join('\n\n') : null
      }

      /** The transcript with the results the caller wants shortened: same messages, same places, other text. */
      const shortened = async (messages: BaseMessage[], turn: number): Promise<BaseMessage[]> => {
        try {
          const texts = await options.shortenResults?.(messages, turn)
          if (texts == null || Object.keys(texts).length === 0) {
            return messages
          }

          return messages.map(message => {
            const content = ToolMessage.isInstance(message) ? texts[message.tool_call_id] : undefined

            return content == null ? message : new ToolMessage({
              id: message.id, name: message.name, tool_call_id: (message as ToolMessage).tool_call_id,
              status: (message as ToolMessage).status, content,
            })
          })
        } catch (e) {
          log.warn('Agent results hook failed', { action, error: e })

          return messages
        }
      }

      /** What waits in the inbox. A failing inbox costs the messages, never the run. */
      const read = async (how: keyof AgentInbox): Promise<Array<string | AgentInboxEntry>> => {
        if (args.inbox == null) {
          return []
        }
        try {
          return (await args.inbox[how]()).filter(item => typeof item === 'string'
            ? item.trim() !== ''
            : typeof item?.text === 'string' && (item.text.trim() !== '' || (item.media?.length ?? 0) > 0))
        } catch (e) {
          log.warn('Agent inbox failed', { how, error: e })
          return []
        }
      }

      const retried = (error: unknown, model?: string): void => {
        try {
          options.onRetry?.({ error, action, ...(model != null ? { model } : {}) })
        } catch (e) {
          log.warn('Agent retry hook failed', { action, error: e })
        }
      }

      /** One round's answer — `null` once the deadline has passed: nothing is asked after it. */
      const ask = task('call-llm', async (
        { messages, turn, summary = false }: { messages: BaseMessageLike[], turn: number, summary?: boolean },
      ): Promise<AIMessage | null> => {
        if (expired()) {
          loop.expired = true

          return null
        }

        const [first, ...rest] = messages as BaseMessage[]
        const opening = composed?.tail != null && first != null ? withTail(first, composed.tail) : [first]
        const round = [...head, ...opening, ...rest].filter(message => message != null)
        const busy = makeBusyWait({ action })

        while (true) {
          const { rung: current, provider: marker, tooled, choosable, modelId } = rungs.active()
          const startedAt = Date.now()
          // Every round is spelled for the answering model's provider — media parts of the opening
          // and of any message after it — BEFORE it is marked, so a marker lands on the provider's
          // own block. The transcript keeps the neutral parts.
          const wire = loopMediaUtils.render(round, current)
          // Each round strips and re-marks copies: the system and project message once, and the
          // growing conversation read back from the round before.
          const patch = cached
            ? marker?.loopCache?.(wire, current.model, hints)
            : undefined

          // No signal of the person's stop nor of the run's deadline: an abort inside this task fails the whole
          // run, an aborted call is never billed or traced although the provider charges for it, and a client
          // watching the stream would be left showing an open run. The deadline is met between calls instead:
          // none starts after it (above), and one that started before it answers in full and is spectated like
          // any other. The one signal a call gets is its own idle limit (`callIdleMs`): a stream held open in
          // silence delivers nothing to bill or trace, and nothing else would ever end it.
          const callOptions = {
            ...patch?.options,
            runName: action,
            metadata: { purpose },
            // The summary of a stopped run keeps its tools bound — a transcript carrying tool blocks
            // needs them declared — but may choose none, and has a deadline of its own.
            ...(summary
              ? { ...(choosable ? { tool_choice: 'none' } : {}), timeout: AGENT_STOP_SUMMARY_TIMEOUT_MS }
              : {}),
          } as Parameters<typeof tooled.stream>[1]

          let final: AIMessageChunk | undefined
          try {
            const stream = streamHelper.guarded(
              async signal => await tooled.stream(
                (patch?.messages ?? wire) as BaseMessageLike[], { ...callOptions, signal } as typeof callOptions,
              ),
              options.callIdleMs ?? AGENT_CALL_IDLE_MS,
            )
            for await (const chunk of stream) {
              final = final != null ? final.concat(chunk) : chunk
            }
            const discarded = final != null ? marker?.discards?.(final) : undefined
            if (discarded != null) {
              throw new AgentCallDiscardedError(discarded)
            }
          } catch (e) {
            if (final != null && e instanceof AgentCallDiscardedError) {
              // What arrived is billed, and dropped: none of its calls runs, however whole one looks.
              await spectate?.(messages as ModelInputItem[], new AIMessage(cacheHelper.withCacheTiers(final)), action, turn, startedAt, modelId)
            }
            if (options.fatal?.(e) === true) {
              throw e
            }
            if (summary) {
              // Narration about work already done: a failed summary costs the summary, never the run.
              log.warn(loop.exhausted ? 'Agent final answer failed' : 'Agent stop summary failed', { action, error: e })

              return new AIMessage({ content: '' })
            }
            if (expired()) {
              // A fallback would be a call started after the deadline: the run ends with what it did so far.
              loop.expired = true

              return null
            }
            const again = busy.again(e)
            if (!again && rungs.next(round)) {
              // The client's own retries are spent: the same round goes to the next fallback, and the run stays there.
              log.warn('Agent model failed, a fallback answers', {
                action, failed: modelId, fallback: rungs.active().modelId, error: e,
              })
              retried(e, modelId)
              continue
            }
            if (again) {
              log.warn('Agent model did not finish its answer, the same round is asked again', { action, model: modelId, error: e })
            } else if (!await busy.over(e)) {
              // No model is left to ask instead, and this one is not only out of capacity for now.
              throw e
            }
            retried(e, modelId)
            loop.expired = expired()
            loop.stopped = halted()
            if (loop.expired || loop.stopped) {
              return null
            }
            continue
          }

          // The calls as the provider recorded them: streamed fragments of parallel calls can lose their arguments.
          const result = toolCallsHelper.messageOf(cacheHelper.withCacheTiers(final!), marker)
          await spectate?.(messages as ModelInputItem[], result, action, turn, startedAt, modelId)

          // Nothing runs after a summary, so a tool call in it — a provider that dropped `tool_choice` —
          // would only leave the transcript with a call nobody answered.
          return summary && (result.tool_calls?.length ?? 0) > 0 ? textOnly(result) : result
        }
      })

      // A rejected task aborts the whole superstep, killing every sibling call in the same batch —
      // `safeInvokeTool` is what keeps a bad argument from costing the work the others finished.
      const call = task(
        'call-tool',
        async (toolCall: ToolCall) => toolHelper.safeInvokeTool(toolSet, toolCall, options.fatal),
      )

      const agent = entrypoint(entrypointName, async (messages: BaseMessageLike[]) => {
        let response = await ask({ messages, turn: 0 })
        let turn = 0
        let nudges = 0

        while (true) {
          if (response == null) {
            // The deadline: nothing more is asked, and what runs has finished.
            break
          }
          messages = addMessages(messages, [response])

          try {
            await Promise.all(chain.map(async plugin =>
              plugin.onTurn?.(run, messages as BaseMessage[])))
          } catch (e) {
            log.warn('Agent plugin failed on turn', e)
          }

          if (loop.stopped || loop.exhausted) {
            // The summary — or the one answer of a run out of rounds — has answered. Nothing runs after it.
            break
          }

          const calls = response.tool_calls ?? []
          if (calls.length === 0) {
            if (halted()) {
              // The stop met the answer that ends the run anyway: that answer is the last word.
              loop.stopped = true
              break
            }
            if (expired()) {
              // Past the deadline nothing would answer what waits: the inbox is left to its holder.
              loop.expired = true
              break
            }
            if (idleHooks.length > 0 && nudges < idleNudges) {
              // The inbox is not read here: a round the nudge brings drains it as every round does, and only the
              // end — no hook with anything left to say — may close it.
              const nudge = await idleText(messages as BaseMessage[])
              if (nudge != null) {
                nudges += 1
                messages = addMessages(messages, [new HumanMessage({ content: nudge })])
                response = await ask({ messages, turn })
                continue
              }
            }
            // Where the run would end, the person may still be talking: what waits goes on the
            // transcript and the loop goes on; nothing waiting closes the inbox.
            const late = await read('drainOrClose')
            if (late.length === 0) {
              break
            }
            messages = addMessages(messages, [inboxTurn(late, rungs.active().rung, messages as BaseMessage[])])
            response = await ask({ messages, turn })
            continue
          }

          if (!halted() && expired()) {
            // The answer came in after the deadline: it is kept — it was billed — but nothing it asks for
            // starts. Each of its calls is answered unrun, so the transcript stays one a provider accepts.
            messages = addMessages(messages, calls.map(toolCall => unrunResult(toolCall, AGENT_EXPIRED_TOOL_RESULT)))
            loop.expired = true
            break
          }

          const turns = turnsOf()
          if (++turn > turns) {
            throw new AgentLoopExhaustedError(`${turns}`)
          }
          flow.updatePayload({ runId: run.id, turn })

          // Checked as the answer arrives — the model call itself is never aborted. A stopped run
          // answers every call of the answer instead of running it; tools already running finish.
          const skipped = halted()
          const results = skipped ? calls.map(toolCall => unrunResult(toolCall)) : await Promise.all(calls.map(async toolCall => {
            let output: unknown = null
            let error: string | null = null
            try {
              output = await call(toolCall)
              if (typeof output === 'object' && output != null && 'error' in output) {
                error = String((output as { error: unknown }).error)
              }
            } catch (e) {
              error = `Error during tool call: ${(e as Error).message}`
            }

            // A tool result is text: a tool cannot hand the model an image (a tool that needs a
            // model to SEE something makes its own media call and returns what it saw).
            return new ToolMessage({
              tool_call_id: toolCall.id!,
              name: toolCall.name,
              content: error ?? loopMediaUtils.toolText(output),
              status: error != null ? 'error' : 'success',
            })
          }))

          // Tool results first, then any turn of the person's: the order both providers accept.
          messages = addMessages(messages, results)

          if (skipped || halted()) {
            // ONE summary call ends a stopped run. It drains nothing: the stop supersedes whatever
            // is still waiting.
            loop.stopped = true
            messages = addMessages(messages, [new HumanMessage({ content: AGENT_STOP_INSTRUCTION })])
            response = await ask({ messages, turn, summary: true })
            continue
          }

          if (options.finalAnswer != null && turn >= turns) {
            // The rounds are spent and the caller asked for an answer rather than a failure: ONE call, which may
            // choose no tool, ends the run. It drains nothing — what waits stays with its holder.
            loop.exhausted = true
            messages = addMessages(messages, [new HumanMessage({ content: options.finalAnswer })])
            response = await ask({ messages, turn, summary: true })
            continue
          }

          const waiting = await read('drain')
          if (waiting.length > 0) {
            // The run's answering rung decides: a part it cannot be handed goes as its fallback text.
            messages = addMessages(messages, [inboxTurn(waiting, rungs.active().rung, messages as BaseMessage[])])
          }
          messages = await shortened(messages as BaseMessage[], turn)
          response = await ask({ messages, turn })
        }

        return messages
      })

      // --- Working -----------------------------------------------------------------------------
      flow.transit(AgentRunTransition.Work, true)

      let transcript: BaseMessage[] = [opening]
      let result: AgentResult
      let finished = false

      const finish = async (outcome: AgentRunOutcome): Promise<void> => {
        if (finished) {
          return
        }
        finished = true

        for (const plugin of chain) {
          // A read-only run records nothing: only a finish hook its plugin declares read-only runs (a compaction,
          // a history line — each a write beside the run that holds the subject).
          if (readOnly != null && plugin.readOnly?.finish !== true) {
            continue
          }
          try {
            await plugin.onFinish?.(run, result, outcome)
          } catch (e) {
            // Finalization is bookkeeping about work that is already done. A compaction that fails
            // must not turn a finished run into a failed one, nor block whatever the caller does
            // after this — unlocking, committing, reporting.
            log.warn('Agent plugin failed on finish', { plugin: plugin.alias, error: e })
          }
        }

        flow.transit(
          outcome.status === AgentRunStatus.Ok ? AgentRunTransition.Finish : AgentRunTransition.Fail,
          outcome.status === AgentRunStatus.Ok,
          outcome.error?.message ?? outcome.note,
        )
      }

      try {
        let last: Record<string, unknown> = {}
        // The mode is named, never inherited: a run inside a pipeline step would take the pipeline's own mode, whose
        // steps are the values themselves — the transcript would read as missing and the run would answer an empty
        // message over an opening-only transcript, whatever the model said.
        for await (const step of await agent.stream([opening], { streamMode: 'updates' })) {
          last = step as Record<string, unknown>
        }

        const produced = last[entrypointName] as BaseMessage[] | undefined
        transcript = produced ?? [opening]
        const message = [...transcript].reverse().find(item => item instanceof AIMessage) as AIMessage
          ?? new AIMessage({ content: '' })

        flow.transit(AgentRunTransition.Finalize, true)

        result = {
          message,
          messages: transcript,
          run: { id: run.id, conversation, finish },
          ...(loop.stopped ? { stopped: true } : {}),
          ...(loop.expired ? { expired: true } : {}),
          ...(loop.exhausted ? { exhausted: true } : {}),
        }

        if (autoFinish) {
          const note = loop.stopped ? AGENT_STOPPED_NOTE : loop.expired ? AGENT_EXPIRED_NOTE : undefined
          await finish({ status: AgentRunStatus.Ok, ...(note != null ? { note } : {}) })
        }

        return result
      } catch (e) {
        const error = e instanceof Error ? e : new Error(String(e))
        result = {
          message: new AIMessage({ content: '' }),
          messages: transcript,
          run: { id: run.id, conversation, finish },
        }

        // A failed run is ALWAYS finalized here, `autoFinish` or not. Deferring finalization means
        // "the caller will decide the outcome once it knows it" — but a caller that never received
        // a handle, because `invoke` threw instead of returning one, has no way to. Leaving it
        // unfinished would drop the run out of the conversation entirely, and a run that vanishes
        // from the history is one the next session repeats verbatim.
        await finish({ status: AgentRunStatus.Failed, error })

        throw error
      }
    },
  }

  return model
}
