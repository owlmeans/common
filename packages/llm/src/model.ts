import { Ajv, type JSONSchemaType } from 'ajv'
import { AIMessage, BaseMessage, type AIMessageChunk, type MessageContent, type MessageFieldWithRole } from '@langchain/core/messages'
import { PromptRegion, StructuredMode, type NullKind } from '@owlmeans/llm-common'
import { logger } from '@owlmeans/log'
import { DEFAULT_MODEL_RETRIES, EMPTY_CONTENT_STUB, LlmNoticeKind, MAX_CACHE_BREAKPOINTS, TAIL_JSON_FORMAT, TAIL_SCHEMA_INSTRUCTION } from './consts.js'
import { LlmMissconfiguredError, LlmModelError, type LlmSchemaRejection } from './errors.js'
import { executionPolicyHelper } from './execution/policy.js'
import { CacheBoundary } from './plugins/consts.js'
import type { LlmLoopCacheHints, LlmPlugin, LlmSystemBlock, PromptBoundary } from './plugins/types.js'
import { cacheHelper } from './helpers/cache.js'
import { capabilityHelper } from './helpers/capabilities.js'
import { jsonHelper } from './helpers/json.js'
import { normalizeInput } from './helpers/messages.js'
import { retryHelper } from './helpers/retry.js'
import { spectate } from './helpers/spectate.js'
import { toolCallsHelper } from './helpers/tool-calls.js'
import type {
  ModelConfig, LlmAskOptions, LlmInvokeOptions, SchemaPlacement, LlmModel, LlmModelOptions, LlmRequestOptions, LlmSpectator,
  LlmSpectatorNotice, LlmTalkOptions, LlmToolConversation, ModelInput, RefferedResult,
} from './types.js'
import { attemptUtils } from './utils/attempts.js'
import { STOP_LAST_RUNG, STOP_NEXT_RUNG } from './utils/attempts/consts.js'
import type { AttemptStep, CallAttempts, SchemaVerdict } from './utils/attempts/types.js'
import { guidanceUtils } from './utils/guidance.js'
import type { CallGuidance } from './utils/guidance/types.js'
import { configUtils } from './utils/config.js'
import { markUtils } from './utils/marks.js'
import { mediaUtils } from './utils/media.js'
import { messageUtils } from './utils/messages.js'
import { reportNull } from './utils/null-report.js'
import type { NullReportParams } from './utils/null-report/types.js'
import { pruneUtils } from './utils/prune.js'
import { refusalUtils } from './utils/refusal.js'
import { makeRoundsUtils } from './utils/rounds.js'
import type { RoundsAnswer, RoundsStop } from './utils/rounds/types.js'
import type { Rung } from './utils/rungs/types.js'
import { rungUtils } from './utils/rungs.js'
import { streamUtils } from './utils/stream.js'
import type { StreamLiveness } from './utils/stream/types.js'
import { observerUtils } from './utils/observer.js'
import type {
  ActiveRung, CallControl, CallControlParams, PrepareRequest, PreparedRequest, StreamOptions, StructuredTurn,
} from './types.local.js'
import { promptUtils } from './utils/prompt.js'
import { schemaUtils } from './utils/schema.js'

const log = logger('llm')

const isSystem = (msg: MessageFieldWithRole): boolean =>
  msg instanceof BaseMessage ? msg.getType() === 'system' : `${msg.role}` === 'system'

const textOf = (content: MessageContent | undefined): string => {
  if (typeof content === 'string') {
    return content.trim()
  }
  if (Array.isArray(content)) {
    return content
      .map(part => {
        const text = (part as unknown as { text?: unknown }).text
        return typeof text === 'string' ? text : ''
      })
      .filter(text => text !== '')
      .join('\n\n')
      .trim()
  }
  return ''
}

/**
 * Detach the caller's LEADING system messages and return their text.
 *
 * They are re-emitted as the `Context` block of the composed prompt — the project message, or
 * the system message itself for a caller that adopted no persona — which is what keeps a caller
 * that still builds its own `SystemMessage` working unchanged. Only the leading run is taken:
 * a system message deliberately placed mid-conversation is an operator instruction whose
 * position carries meaning, and moving it would change what the model sees.
 */
const takeLeadingSystem = (msgs: MessageFieldWithRole[]): string[] => {
  const carried: string[] = []
  while (msgs.length > 0 && isSystem(msgs[0])) {
    const [msg] = msgs.splice(0, 1)
    const text = textOf(msg.content)
    if (text !== '') {
      carried.push(text)
    }
  }

  return carried
}

/**
 * Build the four-method model API on top of a LangChain chat model.
 *
 * Everything provider-specific — how the client is refined between retries, how
 * structured output is requested, whether prompt caching exists — is delegated to the
 * `LlmPlugin` of the rung being called (see `plugins/`), so a fallback on another provider is
 * asked in that provider's shape. The model itself only owns the provider-independent parts:
 * streaming under connection and progress deadlines, retry/fallback escalation, schema validation and
 * coercion, spectator logging, and null diagnostics.
 */
export const makeLlmModel = ({
  model,
  outputErrors = false,
  captureNull = false,
  retries = DEFAULT_MODEL_RETRIES,
  purpose,
  prompt,
  prompts,
  files,
  utility,
  results,
  prune = false,
}: LlmModelOptions, spectator: LlmSpectator): LlmModel => {

  // Every error, not the first: the default correction lists them and a repeat is judged on all.
  const ajv = new Ajv({ strict: false, allErrors: true })

  // Each rung's config and plugin are static per model instance: a REFINED instance is
  // rebuilt from `lc_kwargs` and does not reliably carry the metadata back.
  const rungs = rungUtils.rungsOf(model)

  /**
   * Where on the escalation ladder this call starts.
   *
   * The ladder has exactly `retries` rungs, so a seed past the last one buys nothing and
   * would only inflate the attempt number handed to `refine`. Clamped, `refineModel` sees
   * at most `2 * (retries - 1)` — the escalator's own doubling stays bounded by the
   * output cap either way.
   */
  const ladderSeed = (escalation?: number): number =>
    Math.max(0, Math.min(Math.floor(escalation ?? 0), retries - 1))

  /**
   * Prepare one request for one rung, in dependency order:
   *
   * 1. normalize (copies — the caller's messages are never edited), strip any cache marker they
   *    carry, drop blank content, spell every neutral media part in the rung's dialect and check
   *    the media against the provider's limits;
   * 2. note the caller's first `stable` non-system messages — the lead that repeats across calls;
   * 3. compose: the caller's leading system text becomes `Context`, and the result is laid out as
   *    `[system, project message, …caller]` — stable for a persona, for a step, for a batch;
   * 4. append the tail and the JSON / tool / no-think directives to the final message;
   * 5. plan the breakpoints — role + skills, packages, the project message, the last noted lead
   *    message — and let the rung's plugin place them in its dialect, or send plain strings.
   *
   * With no prompt service wired, steps 3 and 4 add nothing: the caller's own messages go out.
   */
  const prepare = async (
    { input, action, json, toolName, schemaText, skills, stable = 0, focus, cacheMax }: PrepareRequest,
    { model, plugin, config }: Rung,
  ): Promise<PreparedRequest> => {
    const msgs = normalizeInput(input)
    promptUtils.stripCacheMarkers(msgs)
    promptUtils.dropBlankContent(msgs)
    mediaUtils.render(msgs, plugin, config)
    // Identities, not positions: composition puts messages in front of these.
    const lead = new Set(msgs.filter(msg => messageUtils.roleOf(msg) !== 'system').slice(0, Math.max(0, stable)))

    let system: LlmSystemBlock[] = []
    let projectAt = -1
    let ttl = markUtils.resolveTtl()
    let cached = true
    if (prompts != null) {
      const carried = takeLeadingSystem(msgs)
      const merged = executionPolicyHelper.mergeFocus(prompt?.focus, focus)
      const composed = await prompts().compose(
        {
          ...prompt,
          context: [...(prompt?.context ?? []), ...carried],
          callSkills: skills ?? prompt?.callSkills,
          ...(merged != null ? { focus: merged } : {}),
        },
        msgs,
        { model, provider: plugin, purpose, action, files, utility, results },
      )
      ttl = composed.cache.ttl
      cached = composed.cache.enabled
      // Defensive: a chain whose context plugin was replaced may drop the caller's own system
      // text — then it goes back exactly as the caller sent it.
      const head: MessageFieldWithRole[] = composed.system == null && composed.project == null
        ? carried.map(text => ({ role: 'system', content: text }))
        : []
      if (composed.system != null) {
        head.push({ role: 'system', content: composed.system })
        system = composed.blocks.filter(block => block.region === PromptRegion.System)
      }
      if (composed.project != null) {
        projectAt = head.length
        head.push({ role: 'user', content: composed.project })
      }
      msgs.unshift(...head)
      if (composed.tail != null) {
        promptUtils.appendTail(msgs, composed.tail)
      }
      // A request that is only a system message has nowhere for the directives — and Anthropic
      // refuses it outright.
      if (msgs.every(msg => messageUtils.roleOf(msg) === 'system')) {
        msgs.push({ role: 'user', content: EMPTY_CONTENT_STUB })
      }
    }

    if (schemaText != null) promptUtils.appendTail(msgs, schemaText)
    if (json) promptUtils.ensureJsonMention(msgs)
    // A model that refuses a pinned tool is asked for it in words; `toolChoice` sends `auto`.
    if (toolName != null && plugin?.pinsTool?.(config) === false) promptUtils.ensureToolCall(msgs, toolName)
    // The soft switch is for models with no request-level control; a plugin that sends the
    // real parameter must not also get the directive as prompt text.
    promptUtils.applyNoThink(msgs, config.disableThinking === true && plugin?.suppressesThinking?.(config) !== true)

    // The final message is the per-call payload and its tail: no boundary ever closes on it.
    const final = msgs.length - 1
    const boundaries: PromptBoundary[] = []
    if (cached) {
      boundaries.push(...markUtils.systemBoundaries(system, ttl))
      if (projectAt >= 0 && projectAt < final) {
        boundaries.push({
          kind: CacheBoundary.Project, message: projectAt, ttl: ttl.project,
          prefixChars: messageUtils.charsThrough(msgs, projectAt),
        })
      }
    }
    for (let at = final - 1; at > projectAt; at--) {
      if (lead.has(msgs[at])) {
        boundaries.push({
          kind: CacheBoundary.Stable, message: at, ttl: ttl.stable, prefixChars: messageUtils.charsThrough(msgs, at),
        })
        break
      }
    }

    // What a tool round re-marks: the opening as composed, before any marker.
    const hints: LlmLoopCacheHints = {
      ...(system.length > 0 ? { system } : {}), ...(projectAt >= 0 ? { project: projectAt } : {}), ttl,
    }
    const budget = Math.max(0, Math.min(cacheMax ?? MAX_CACHE_BREAKPOINTS, MAX_CACHE_BREAKPOINTS))
    if (plugin?.patchPrompt == null || boundaries.length === 0 || budget === 0) {
      return { msgs, options: {}, placed: 0, plain: msgs, hints, cached }
    }
    const patch = plugin.patchPrompt({ model, config, messages: msgs, system, boundaries, budget })
    if (patch.placed > 0) {
      log.debug('Prompt caching', { provider: plugin.type, breakpoints: patch.placed, candidates: boundaries.length })
    }

    return { msgs: patch.messages, options: patch.options ?? {}, placed: patch.placed, plain: msgs, hints, cached }
  }

  /**
   * `prepare` bound to one call, re-run only when an attempt lands on a rung of another family
   * or cache or media dialect — a fallback on another provider, an explicit-cache OpenAI model falling
   * back to one that caches implicitly, a Responses-API model falling back to chat completions. The rungs are visited in order, so re-preparing on every
   * change is enough; each preparation starts again from the caller's untouched input.
   */
  const preparing = (request: PrepareRequest): (rung: Rung) => Promise<PreparedRequest> => {
    let prepared: { key: string, request: PreparedRequest } | null = null
    return async rung => {
      const key = `${rung.plugin?.family ?? ''}|${rung.plugin?.cacheDialect?.(rung.config) ?? ''}|${rung.plugin?.mediaDialect?.(rung.config) ?? ''}`
      if (prepared == null || prepared.key !== key) {
        prepared = { key, request: await prepare(request, rung) }
      }
      return prepared.request
    }
  }

  /**
   * The request one attempt sends: the call's cached preparation — or, once a refusal left guidance,
   * the caller's input with that guidance after it, prepared afresh for the rung. Prepared rather
   * than appended, so the tail and the directives still close the final message.
   */
  const attemptRequest = async <T>(
    prepared: (rung: Rung) => Promise<PreparedRequest>, request: PrepareRequest, guidance: CallGuidance<T>, rung: Rung,
  ): Promise<PreparedRequest> => guidance.active()
    ? await prepare({ ...request, input: guidance.input(request.input) }, rung)
    : await prepared(rung)

  const notifyRef =<T>(ref: RefferedResult<T> | undefined, value: T): void => {
    if (ref != null) {
      ref.value = value
      void ref.callback?.(value).finally()
    }
  }

  /**
   * Give a spectator one best-effort terminal-error observation without allowing that
   * observation to replace the work's real failure. Keeping this outside `withRetry` means
   * transient attempts stay private to the retry ladder.
   */
  const observeFailure = async <T>(action: string, work: () => Promise<T>): Promise<T> => {
    try {
      return await work()
    } catch (error) {
      try {
        await spectator.error?.({ action, error })
      } catch (observerError) {
        log.warn('Model spectator observation failed', observerError)
      }
      throw error
    }
  }

  /**
   * Tell the spectator what happened inside a call's retry ladder. Best effort: an observer that
   * throws or rejects is logged, and the call goes on exactly as it would without one.
   */
  const notice = async (event: LlmSpectatorNotice): Promise<void> => {
    if (spectator.notice == null) return
    try {
      await spectator.notice(event)
    } catch (error) {
      log.warn('Model spectator notice failed', { action: event.action, kind: event.kind, error })
    }
  }

  /** The per-call state every method builds the same way, before its first attempt. */
  const controlOf = <T>(input: ModelInput, { action, guide, fatal, escalation }: CallControlParams<T>): CallControl<T> => {
    const ladder = mediaUtils.ladderFor(rungs, mediaUtils.needsOf(normalizeInput(input)))
    const seed = ladderSeed(escalation)

    return {
      action, fatal, ladder, seed,
      guidance: guidanceUtils.of(guide, action, fatal),
      attempts: attemptUtils.of({ ladder, seed, retries, fatal }),
    }
  }

  /**
   * The caller's filter refused the attempt: the spectator hears of it, and the call's guidance gets
   * it. The budget never climbs for it — the answer came back whole and was judged on what it says,
   * which a bigger output budget or more effort does not change (a truncated answer is a null result
   * and climbs there). Answers the error the attempt throws; a fatal one passes straight through.
   */
  const filterRefused = async <T>(
    { action, fatal, guidance }: CallControl<T>, error: unknown, attempt: number, output: T,
  ): Promise<unknown> => {
    if (retryHelper.isFatalError(error, fatal) != null) return error
    await notice({ action, kind: LlmNoticeKind.Rejected, attempt, reason: refusalUtils.reasonOf(error) })

    return await guidance.refused(error, attempt, output)
  }

  /**
   * The schema refused the attempt: the spectator hears of it, and the call learns whether the same
   * refusal came back after a correction — then the next rung is asked, or the call ends. The budget
   * never climbs for it: a bigger budget does not fix a wrong shape.
   */
  const schemaRefused = async <T>(
    { action, guidance, attempts }: CallControl<T>, refusal: LlmSchemaRejection, attempt: number,
  ): Promise<SchemaVerdict> => {
    const paths = refusalUtils.pathsOf(refusal.details)
    const verdict = attempts.schemaRefused(refusal, attempt, guidance.active())
    const { signature } = verdict
    await notice({ action, kind: LlmNoticeKind.Rejected, attempt, reason: refusalUtils.reasonOf(refusal), signature, paths })
    if (verdict.next !== 'retry') {
      log.warn('Model repeated a schema refusal', { action, attempt, next: verdict.next, paths })
      const reason = verdict.next === 'rung' ? STOP_NEXT_RUNG : STOP_LAST_RUNG
      await notice({ action, kind: LlmNoticeKind.Stopped, attempt, reason, signature, paths })
    }

    return verdict
  }

  /**
   * Record the diagnostics of a call that produced nothing usable and build the
   * retryable error describing it. The caller throws it, so control flow stays visible.
   */
  const nullResult = async (
    kind: NullKind,
    config: Partial<ModelConfig>,
    p: Omit<NullReportParams, 'kind' | 'purpose' | 'config'>,
    parsed: boolean = false,
  ): Promise<LlmModelError> => {
    await reportNull(spectator, captureNull, { ...p, kind, purpose, config })
    const toolCalls = (p.raw as unknown as { tool_calls?: unknown[] } | null)?.tool_calls?.length ?? 0
    const content = JSON.stringify(p.raw?.content ?? null).substring(0, 120)
    return new LlmModelError(
      `null-output:raw=${p.raw != null}, parsed=${parsed}, toolCalls=${toolCalls}, content=${content}`
    )
  }

  /**
   * Rebuild the model for one attempt (`CallAttempts.at`).
   *
   * The attempts walk the call's ladder — the fallback chain the service hung off the primary, less
   * the rungs that do not accept the media the call carries — each rung gets
   * {@link FALLBACK_AFTER_ATTEMPTS} of them and the last keeps the rest; a repeated schema refusal
   * moves on early. A rung on another provider is fine: everything provider-shaped (the refine, the
   * prompt rendering, the structured-output call) is taken from the rung's own plugin, never the
   * primary's. The output budget follows `climb` and effort `rungAttempt` — both count only the
   * failures a bigger budget can fix.
   *
   * Every attempt gets its own traffic observer (`LlmRefineParams.observe`): the plugin hands it the
   * refined client's fetch, the attempt's deadlines hear its bytes, and a resumed provider stream
   * reaches the spectator as a `resumed` notice. Nothing outlives the attempt.
   */
  const refineModel = ({ rung, attempt, rungAttempt, climb, entered, reason }: AttemptStep, action: string, temperature?: number): ActiveRung => {
    if (entered) {
      log.warn('Switching to fallback model', {
        model: rung.model.getName(), fallback: rung.index, fallbackModel: rung.config.model, attempts: attempt,
      })
    }
    if (rung.plugin == null) return { ...rung, refined: rung.model }

    const observer = observerUtils.of(({ after, resumes }) => {
      log.warn('Model stream resumed', { action, attempt, after, resumes })
      void notice({ action, kind: LlmNoticeKind.Resumed, attempt, reason: `after:${after}` })
    })
    // Read from the ACTIVE rung, so the escalator sizes the model it is actually talking to.
    const maxOutputCap = configUtils.resolveOutputCap(rung.config)
    const refined = rung.plugin.refine({
      base: rung.model, attempt, rungAttempt, climb, temperature, maxOutputCap, observe: observer,
    })

    if (attempt > 0) {
      const maxTokens = (refined as unknown as { maxTokens?: number }).maxTokens
      log.warn('Model retry attempt', { model: refined.getName(), attempt, climb, outputLimit: maxTokens, reason })
    }

    return { ...rung, refined, observer }
  }

  /** What arms an attempt's progress deadline: its observer — none for a rung without a plugin. */
  const livenessOf = ({ config, observer }: ActiveRung): StreamLiveness | undefined =>
    observer != null ? { observer, progressMs: configUtils.progressTimeout(config) } : undefined

  /**
   * Refuse a schema this rung's provider would not show the model as written — before the rung's
   * request, and fatally: the model cannot answer a property it is never shown, and each retry
   * would fail validation the same way.
   */
  const assertSchemaShown = ({ plugin, config }: Rung, schema: unknown): void => {
    const defects = plugin?.schemaDefects?.(config, schema) ?? []
    if (defects.length > 0) {
      throw new LlmMissconfiguredError(`schema-hidden:${config.model ?? config.alias}: ${defects.join('; ')}`)
    }
  }

  /**
   * What `prepare` needs for a structured call: the tool name a model may have to be asked for in
   * words (native), or the schema instruction for the Tail (tail) — never both.
   */
  const structuredPrompt = (
    placement: SchemaPlacement | undefined, toolName: string, innerSchema: unknown,
  ): Pick<PrepareRequest, 'toolName' | 'schemaText'> => placement === 'tail'
    ? { schemaText: `${TAIL_SCHEMA_INSTRUCTION}\n${JSON.stringify(innerSchema)}` }
    : { toolName }

  /** How this rung should be asked for schema-conforming output. */
  const structuredMode = ({ plugin, config }: Rung): StructuredMode => plugin != null
    ? plugin.structuredMode(config as Parameters<LlmPlugin['structuredMode']>[0])
    : (config.structuredOutput === true ? StructuredMode.Native : StructuredMode.Tool)

  /**
   * Shared structured-output core for `invoke`/`request`. Streams under the deadlines
   * (whose break-on-`finish_reason` also dedups the duplicate final chunk some providers
   * emit, which would otherwise corrupt accumulated tool-call arguments), accumulates the
   * chunks and extracts the parsed object.
   *
   * `withStructuredOutput` is deliberately NOT used: it buffers the whole raw stream
   * before yielding, which is too late to dedup.
   */
  const streamStructured = async <T>(
    active: ActiveRung,
    { msgs, options }: PreparedRequest,
    innerSchema: JSONSchemaType<T>,
    toolName: string,
    action: string,
    placement: SchemaPlacement = 'native',
  ): Promise<{ piece: AIMessageChunk | null; result: T | null; mode: StructuredMode }> => {
    const { refined, plugin } = active
    const native = structuredMode(active) === StructuredMode.Native
    const tail = placement === 'tail'
    // `tail`: the schema is in the prompt, so the request carries only a constant format — JSON mode
    // where the provider has a native one, nothing otherwise — and every schema shares the prefix.
    const responseFormat = tail
      ? (native ? TAIL_JSON_FORMAT : undefined)
      : native ? plugin?.responseFormat?.(toolName, innerSchema) : undefined
    // A plugin that declares Native but provides no response_format falls back to tools.
    const mode = responseFormat != null || tail ? StructuredMode.Native : StructuredMode.Tool

    const start = (signal: AbortSignal): Promise<AsyncIterable<unknown>> => {
      const base = { ...options, runName: action, metadata: { purpose }, signal } as StreamOptions
      if (mode === StructuredMode.Native) {
        return refined.stream(msgs, { ...base, ...responseFormat && { response_format: responseFormat } } as unknown as StreamOptions)
      }
      // langchain converts the OpenAI-shaped tool DEFINITION (with `strict`) for either provider,
      // but the `tool_choice` shape is NOT converted — the plugin supplies the right spelling, and
      // for a model that refuses a pinned tool the automatic choice. A reply with no tool call
      // then falls to the content fallback below and, failing that, is a null result retried.
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const strict = plugin?.strictTool?.(active.config, innerSchema) === true
      const bound = refined.bindTools!(
        [{
          type: 'function',
          function: { name: toolName, description: '', parameters: innerSchema, ...(strict ? { strict } : {}) },
        }],
        {
          tool_choice: plugin?.toolChoice(toolName, active.config)
            ?? { type: 'function', function: { name: toolName } },
        }
      )
      return bound.stream(msgs, base)
    }

    let piece: AIMessageChunk | null = null
    for await (const rawChunk of streamUtils.streamWithDeadline(
      start, configUtils.idleTimeout(active.config), undefined, livenessOf(active),
    )) {
      const chunk = rawChunk as AIMessageChunk
      piece = piece == null ? chunk : (piece.concat(chunk) as AIMessageChunk)
    }
    if (piece != null) {
      cacheHelper.withCacheTiers(piece)
    }

    // The provider says the output never matched the schema: nothing in it is read, the attempt is a null result.
    if (piece != null && plugin?.discards?.(piece) != null) {
      return { piece, result: null, mode }
    }

    let result: T | null = null
    if (mode === StructuredMode.Tool) {
      const rawArgs = (piece != null ? toolCallsHelper.reconcile(piece, plugin)[0]?.args : null) ?? null
      result = rawArgs != null
        ? (typeof rawArgs === 'string' ? jsonHelper.parseJsonContent(rawArgs) as T | null : rawArgs as T)
        : null
    }
    // Content fallback: some models ignore the pinned tool (or the JSON mode) and emit the
    // schema-shaped JSON as plain content.
    if (result == null && piece != null) {
      const recovered = jsonHelper.parseJsonContent(piece.content)
      if (recovered != null) result = recovered as T
    }

    return { piece, result, mode }
  }

  /**
   * One plain `ask` request: streamed under the attempt's deadlines, a null result diagnosed (and
   * counted as a climb — a bigger budget may fix it), the answer spectated.
   */
  const askOnce = async (
    active: ActiveRung, { msgs, options, placed }: PreparedRequest, action: string, attempt: number,
    attempts: CallAttempts, stable?: number,
  ): Promise<RoundsAnswer> => {
    const { refined } = active
    const startedAt = Date.now()
    let result: AIMessageChunk | null = null
    for await (const chunk of streamUtils.streamWithDeadline(
      signal => refined.stream(msgs, { ...options, runName: action, metadata: { purpose }, signal } as StreamOptions),
      configUtils.idleTimeout(active.config), undefined, livenessOf(active),
    )) {
      result = result == null ? chunk : result.concat(chunk)
    }
    if (result == null || active.plugin?.discards?.(result) != null) {
      throw attempts.climbing(await nullResult('ask', active.config, {
        action, attempt, startedAt, refined, msgs, raw: result, useCache: placed > 0, stable,
      }))
    }
    cacheHelper.withCacheTiers(result)

    const message = new AIMessage(result)
    const entry = await spectate(spectator, 'ask')(msgs, message, action, attempt, startedAt, active.config.model)

    return { piece: result, message, msgs, placed, startedAt, entry }
  }

  /** The look-tool conversations of `ask` / `invoke` calls made with `tools`. */
  const rounds = makeRoundsUtils({ purpose, spectator, prepare, nullResult, answer: askOnce, liveness: livenessOf })

  /** A stop tool ended a call with tools: its value is the answer, with no filter, guide or schema. */
  const stopWith = <T>(
    ref: RefferedResult<AIMessage> | undefined, conversation: LlmToolConversation, stopped: RoundsStop<T>,
  ): T => {
    if (ref != null) {
      ref.spectatorEntry = stopped.entry
      ref.conversation = conversation
    }
    notifyRef(ref, stopped.message)

    return stopped.value
  }

  const helper: LlmModel = {
    capabilities: () => capabilityHelper.of(model),

    ask: async (
      input,
      {
        ref, filter, guide, action, cacheMax, stable, focus, skills, escalation, fatal, tools,
      }: LlmAskOptions
    ) => {
      return await observeFailure(action, async () => {
        const request: PrepareRequest = { input, action, json: false, skills, stable, focus, cacheMax }
        const prepared = preparing(request)
        const control = controlOf<string>(input, { action, guide, fatal, escalation })
        const { guidance, attempts } = control
        const conversation = tools != null
          ? rounds.of<string>({ kind: 'ask', tools, action, input, request, prepared, fatal, attempts })
          : undefined
        await prepared(rungUtils.rungAt(control.ladder, control.seed).rung)
        return await retryHelper.withRetry({ retries, outputErrors, fatal: attempts.fatal, next: attempts.next }, async i => {
        const active = refineModel(attempts.at(i), action)
        const { refined } = active
        log.debug('Use model to ask', { model: refined.getName(), id: refined.lc_kwargs.model })
        let answered: RoundsAnswer
        if (conversation?.tooled(active) === true) {
          // The rounds run INSIDE this attempt: a failure anywhere in them fails the attempt, and the
          // ladder (rung, budget climb, guidance) goes on exactly as for a plain answer.
          const outcome = await conversation.converse(active, i, guidance)
          if ('stopped' in outcome) {
            return stopWith(ref, conversation.conversation(), outcome.stopped)
          }
          answered = outcome.answer
        } else {
          // An earlier attempt of a call with tools may have looked something up: then it rides the input.
          const carried = conversation?.plain(guidance)
          answered = await askOnce(active, carried != null
            ? await prepare({ ...request, input: carried }, active)
            : await attemptRequest(prepared, request, guidance, active), action, i, attempts, stable)
        }
        const { piece: result, message, msgs, placed, startedAt, entry } = answered
        const useCache = placed > 0

        let output: string = typeof result.content === 'string'
          ? result.content
          : Array.isArray(result.content)
            ? result.content
              .filter((c): c is { type: string; text: string } =>
                typeof c === 'object' && c !== null && 'type' in c && c.type === 'text'
              )
              .map(c => c.text)
              .join('')
            : ''

        // A completion can carry text in blocks this strict filter does not name — the tolerant
        // extractor reads any block with a string `text`. Only consulted once the strict pass
        // found nothing, so the usual path keeps its exact spacing.
        if (output.trim() === '') {
          output = textOf(result.content)
        }

        if (ref != null) ref.spectatorEntry = entry

        // An empty completion is a NULL RESULT, and it is diagnosed here rather than blamed on
        // the caller. Both shipped filters return null only for empty input, so letting one run
        // first reported every empty answer as `filter-rejected` — naming the innocent party and,
        // worse, skipping `reportNull`, whose stop reason and output-token count are the only
        // things that say WHY nothing came back (a model that spent its whole budget thinking).
        if (output.trim() === '') {
          throw attempts.climbing(await nullResult('ask', active.config, {
            action, attempt: i, startedAt, refined, msgs, raw: result, useCache, stable,
          }))
        }

        const produced = output
        if (filter != null) {
          let filtered: string | null
          try {
            filtered = await filter(produced, message)
          } catch (error) {
            throw await filterRefused(control, error, i, produced)
          }
          if (filtered == null) {
            // The OUTPUT, not the message envelope: `JSON.stringify(new AIMessage(...))` is 80
            // constant characters of LangChain serialization stub and says nothing at all.
            throw await filterRefused(control, new LlmModelError(`filter-rejected:${produced.substring(0, 200)}`), i, produced)
          }
          output = filtered
        }

        if (ref != null && conversation != null) ref.conversation = conversation.conversation(produced)
        notifyRef(ref, message)
        return output
        })
      })
    },

    talk: async (
      input,
      {
        ref, filter, guide, action, cacheMax, stable, focus, skills, escalation, fatal,
      }: LlmTalkOptions
    ) => {
      return await observeFailure(action, async () => {
        const request: PrepareRequest = { input, action, json: false, skills, stable, focus, cacheMax }
        const prepared = preparing(request)
        const control = controlOf<AIMessage>(input, { action, guide, fatal, escalation })
        const { guidance, attempts } = control
        await prepared(rungUtils.rungAt(control.ladder, control.seed).rung)
        return await retryHelper.withRetry({ retries, outputErrors, fatal: attempts.fatal, next: attempts.next }, async i => {
        const active = refineModel(attempts.at(i), action)
        const { refined } = active
        const { msgs, options, placed } = await attemptRequest(prepared, request, guidance, active)
        log.debug('Use model to talk', { model: refined.getName(), id: refined.lc_kwargs.model })
        const startedAt = Date.now()
        let result: AIMessageChunk | null = null
        for await (const chunk of streamUtils.streamWithDeadline(
          signal => refined.stream(msgs, { ...options, runName: action, metadata: { purpose }, signal } as StreamOptions),
          configUtils.idleTimeout(active.config), undefined, livenessOf(active),
        )) {
          result = result == null ? chunk : result.concat(chunk)
        }
        if (result == null) {
          throw attempts.climbing(await nullResult('talk', active.config, {
            action, attempt: i, startedAt, refined, msgs, raw: result, useCache: placed > 0, stable,
          }))
        }
        cacheHelper.withCacheTiers(result)

        let message: AIMessage | null = new AIMessage(result)
        const entry = await spectate(spectator, 'talk')(msgs, message, action, i, startedAt, active.config.model)
        if (ref != null) ref.spectatorEntry = entry

        if (filter != null) {
          const produced = message
          try {
            message = await filter(message)
          } catch (error) {
            throw await filterRefused(control, error, i, produced)
          }
          if (message == null) {
            throw await filterRefused(control, new LlmModelError('filter-rejected:talk'), i, produced)
          }
        }

        notifyRef(ref, message)
        return message
        })
      })
    },

    invoke: async <T>(
      input: ModelInput,
      schema: JSONSchemaType<T>,
      {
        temperature, ref, filter, guide, action, cacheMax, stable, focus, skills, escalation, fatal, schemaPlacement, tools,
      }: LlmInvokeOptions<T>
    ) => {
      return await observeFailure(action, async () => {
        const { name, innerSchema, validate } = schemaUtils.resolveSchemaValidator<T>(ajv, schema)
        const toolName = schemaUtils.toToolName((innerSchema as { title?: string }).title ?? name)
        const request0: PrepareRequest = { input, action, json: true, skills, stable, focus, cacheMax, ...structuredPrompt(schemaPlacement, toolName, innerSchema) }
        const prepared = preparing(request0)
        const control = controlOf<T>(input, { action, guide, fatal, escalation })
        const { guidance, attempts } = control
        // A rung that converses answers through the output tool, whatever the placement.
        const toolRequest: PrepareRequest = { input, action, json: true, skills, stable, focus, cacheMax, toolName }
        const conversation = tools != null
          ? rounds.of<T>({
            kind: 'invoke', tools, action, input, request: toolRequest, fatal, attempts,
            prepared: schemaPlacement === 'tail' ? preparing(toolRequest) : prepared,
            output: { toolName, innerSchema },
          })
          : undefined
        await prepared(rungUtils.rungAt(control.ladder, control.seed).rung)
        return await retryHelper.withRetry({ retries, outputErrors, fatal: attempts.fatal, next: attempts.next }, async i => {
        const active = refineModel(attempts.at(i), action, temperature)
        const tooled = conversation != null && conversation.tooled(active)
        if (tooled || schemaPlacement !== 'tail') assertSchemaShown(active, innerSchema)
        const { refined } = active
        log.debug('Use model invoke', { model: refined.getName(), id: refined.lc_kwargs.model })
        let turn: StructuredTurn<T>
        if (tooled) {
          // The rounds run INSIDE this attempt; the answer they end on is checked below exactly as a plain one.
          const outcome = await conversation.converse(active, i, guidance)
          if ('stopped' in outcome) {
            return stopWith(ref, conversation.conversation(), outcome.stopped)
          }
          const { piece, msgs, placed, startedAt, entry, result } = outcome.answer
          turn = { piece, result: result as T | null, msgs, placed, startedAt, entry }
        } else {
          // An earlier attempt of a call with tools may have looked something up: then it rides the input.
          const carried = conversation?.plain(guidance)
          const request = carried != null
            ? await prepare({ ...request0, input: carried }, active)
            : await attemptRequest(prepared, request0, guidance, active)
          const { msgs } = request
          const startedAt = Date.now()
          const { piece, result } = await streamStructured(active, request, innerSchema, toolName, action, schemaPlacement)
          // A response that was received is billed even when nothing usable came of it.
          const entry = piece != null
            ? await spectate(spectator, 'invoke')(msgs, new AIMessage(piece), action, i, startedAt, active.config.model)
            : undefined
          turn = { piece, result, msgs, placed: request.placed, startedAt, entry }
        }
        const { piece, msgs, startedAt, entry } = turn
        let result: T | null = turn.result
        if (ref != null && entry != null) ref.spectatorEntry = entry
        if (piece == null || result == null) {
          throw attempts.climbing(await nullResult('invoke', active.config, {
            action, attempt: i, startedAt, refined, msgs, raw: piece,
            schema: { toolName, innerSchema }, useCache: turn.placed > 0, stable,
          }, result != null))
        }

        const message = new AIMessage(piece)

        result = schemaUtils.unwrapNamed(result, name)
        result = jsonHelper.coerceToSchema(result, innerSchema) as T
        const produced = result
        const conversed = (): void => {
          if (ref != null && conversation != null) ref.conversation = conversation.conversation(JSON.stringify(produced))
        }

        if (filter != null) {
          const preFilter = result
          try {
            result = await filter(result, message)
          } catch (error) {
            throw await filterRefused(control, error, i, preFilter)
          }
          if (result == null) {
            throw await filterRefused(
              control, new LlmModelError(`filter-rejected:${JSON.stringify(preFilter).substring(0, 200)}`), i, preFilter,
            )
          }
        }

        if (!validate(result)) {
          const refusal = refusalUtils.rejectionOf(validate.errors ?? [])
          const verdict = await schemaRefused(control, refusal, i)
          // The call ends on this refusal: what the schema allows to be missing is dropped, the
          // caller's filter judges the rest again, and only a valid answer is accepted.
          const pruned = verdict.ends && prune ? pruneUtils.prune(innerSchema, result, refusal.details) : null
          if (pruned != null) {
            let candidate: T | null = pruned.value
            if (filter != null) {
              try {
                candidate = await filter(candidate, message)
              } catch (error) {
                if (retryHelper.isFatalError(error, fatal) != null) throw error
                candidate = null
              }
            }
            if (candidate != null && validate(candidate)) {
              log.warn('Model answer pruned', { action, attempt: i, paths: pruned.paths })
              await notice({ action, kind: LlmNoticeKind.Pruned, attempt: i, signature: verdict.signature, paths: pruned.paths })
              conversed()
              notifyRef(ref, message)
              return candidate
            }
          }
          if (verdict.next === 'stop') throw attempts.stop(refusal, i)
          throw await guidance.refused(refusal, i, result)
        }

        conversed()
        notifyRef(ref, message)
        return result as T
        })
      })
    },

    request: async <T>(
      input: ModelInput,
      schema: JSONSchemaType<T>,
      {
        ref, filter, guide, action, cacheMax, stable, focus, skills, escalation, fatal, schemaPlacement,
      }: LlmRequestOptions
    ) => {
      return await observeFailure(action, async () => {
        const { name, innerSchema, validate } = schemaUtils.resolveSchemaValidator<T>(ajv, schema)
        const toolName = schemaUtils.toToolName((innerSchema as { title?: string }).title ?? name)
        const request0: PrepareRequest = { input, action, json: true, skills, stable, focus, cacheMax, ...structuredPrompt(schemaPlacement, toolName, innerSchema) }
        const prepared = preparing(request0)
        const control = controlOf<AIMessage>(input, { action, guide, fatal, escalation })
        const { guidance, attempts } = control
        await prepared(rungUtils.rungAt(control.ladder, control.seed).rung)
        return await retryHelper.withRetry({ retries, outputErrors, fatal: attempts.fatal, next: attempts.next }, async i => {
        const active = refineModel(attempts.at(i), action)
        if (schemaPlacement !== 'tail') assertSchemaShown(active, innerSchema)
        const { refined } = active
        const request = await attemptRequest(prepared, request0, guidance, active)
        const { msgs } = request
        log.debug('Use model request', { model: refined.getName(), id: refined.lc_kwargs.model })
        const startedAt = Date.now()
        const { piece, result: collected } = await streamStructured(active, request, innerSchema, toolName, action, schemaPlacement)
        let result: T | null = collected
        // A response that was received is billed even when nothing usable came of it.
        const entry = piece != null
          ? await spectate(spectator, 'request')(msgs, new AIMessage(piece), action, i, startedAt, active.config.model)
          : undefined
        if (ref != null && entry != null) ref.spectatorEntry = entry
        if (piece == null || result == null) {
          throw attempts.climbing(await nullResult('request', active.config, {
            action, attempt: i, startedAt, refined, msgs, raw: piece,
            schema: { toolName, innerSchema }, useCache: request.placed > 0, stable,
          }, result != null))
        }

        let message: AIMessage | null = new AIMessage(piece)

        // Structured output delivers the JSON as parsed tool arguments, not as message
        // content. Surface it on `.content` so the AIMessage contract callers rely on holds.
        result = schemaUtils.unwrapNamed(result, name)
        result = jsonHelper.coerceToSchema(result, innerSchema) as T
        message.content = JSON.stringify(result)

        if (filter != null) {
          const produced = message
          try {
            message = await filter(message)
          } catch (error) {
            throw await filterRefused(control, error, i, produced)
          }
          if (message == null) {
            throw await filterRefused(control, new LlmModelError('filter-rejected:request'), i, produced)
          }
        } else if (message.content == null || message.content.toString().trim() === '') {
          throw attempts.climbing(new LlmModelError(`empty-content:${JSON.stringify(message).substring(0, 50)}...`))
        }

        const parsed: unknown = JSON.parse(`${message.content}`)
        if (!validate(parsed)) {
          const refusal = refusalUtils.rejectionOf(validate.errors ?? [])
          const verdict = await schemaRefused(control, refusal, i)
          if (verdict.next === 'stop') throw attempts.stop(refusal, i)
          throw await guidance.refused(refusal, i, message, parsed)
        }

        notifyRef(ref, message)
        return message
        })
      })
    },
  }

  return helper
}
