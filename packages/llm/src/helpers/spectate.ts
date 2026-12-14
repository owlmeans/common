import { AIMessage, BaseMessage } from '@langchain/core/messages'
import type { UsageMetadata } from '@langchain/core/messages'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { SpectatorContentType } from '@owlmeans/llm-common'
import type { AttributedSpectatorArgument, SpectatorEntryMessage, SpectatorMemoMessage } from '@owlmeans/llm-common'
import { logger } from '@owlmeans/log'
import type { LlmSpectator, ModelInputItem } from '../types.js'
import { mediaUtils } from '../utils/media.js'
import { cacheHelper } from './cache.js'
import type { SpectateMemo, SpectateOptions } from './spectate/types.js'
import type { MemoizedMessages } from './spectate/types.local.js'

const log = logger('llm')

/**
 * The trace's `content` column is a string; LangChain content is a string-or-blocks union, and
 * tool calls are arrays. Anything non-string must be stored as JSON — a plain string coercion
 * downstream turns it into `[object Object]` and destroys the readable half of the trace
 * (`raw` keeps the payload, but `content` is what trace readers query).
 */
const asText = (content: unknown): string =>
  typeof content === 'string' ? content : JSON.stringify(content) ?? ''

/**
 * Normalize one prompt message into the spectator's storage shape. A binary part (an image, a PDF)
 * is stored as its placeholder `{ type, mime, bytes, sha256 }` in `content` and `raw` alike — a trace
 * never carries a payload.
 */
const describeInput = (msg: ModelInputItem, callType: string): SpectatorEntryMessage => {
  const entry: SpectatorEntryMessage = {
    callType,
    type: 'unknown',
    content: '',
    contentType: SpectatorContentType.Text,
  }

  if (msg instanceof BaseMessage) {
    const content = mediaUtils.redactContent(msg.content)
    entry.type = msg.type
    entry.content = asText(content)
    entry.name = msg.name
    entry.contentType = typeof msg.content === 'string' ? SpectatorContentType.Text : SpectatorContentType.Json
    entry.usage = 'usage_metadata' in msg ? msg.usage_metadata as UsageMetadata : undefined
    entry.raw = JSON.stringify({ message: mediaUtils.redactMessage(msg), content, meta: msg.response_metadata })
  } else if (typeof msg === 'object' && 'content' in msg) {
    entry.type = msg.role as string ?? 'unknown'
    entry.content = asText(mediaUtils.redactContent(msg.content) ?? msg)
    entry.raw = JSON.stringify(mediaUtils.redactMessage(msg))
  } else {
    entry.content = asText(msg)
    entry.raw = JSON.stringify(msg)
  }

  return entry
}

/**
 * A message's stable fingerprint: sha-256 (hex) of its type, name and raw serialization — the whole
 * message, tool calls included — or, without a raw form, its readable content. The readable content
 * alone does not identify a message (two tool-calling turns both read `''`), and keying on the raw
 * form lets a completion and the same message sent back as a later prompt share one fingerprint.
 */
const fingerprintOf = (entry: SpectatorEntryMessage): string =>
  bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(entry.raw != null
    ? [entry.type, entry.name ?? null, entry.raw]
    : [entry.type, entry.name ?? null, entry.contentType, entry.content]))))

/** The reference form of a message already emitted in full: no payload, its usage kept for the meter. */
const referenceOf = (entry: SpectatorEntryMessage, fingerprint: string): SpectatorMemoMessage => ({
  type: entry.type,
  callType: entry.callType,
  content: '',
  ...(entry.name != null ? { name: entry.name } : {}),
  contentType: entry.contentType,
  ...(entry.usage != null ? { usage: entry.usage } : {}),
  fingerprint,
  ref: true,
})

/**
 * The entry's messages under a memo: each fingerprinted, a prompt message the memo (or an earlier
 * message of this entry) already holds turned into a reference. `fresh` is what this entry emits in
 * full — recorded in the memo only once the sink accepted it, so a reference never points at an
 * entry that was lost.
 */
const memoized = (
  memo: SpectateMemo, prompt: SpectatorEntryMessage[], completion: SpectatorEntryMessage,
): MemoizedMessages => {
  const fresh = new Set<string>()
  const messages = prompt.map(entry => {
    const fingerprint = fingerprintOf(entry)
    if (memo.has(fingerprint) || fresh.has(fingerprint)) {
      return referenceOf(entry, fingerprint)
    }
    fresh.add(fingerprint)

    return { ...entry, fingerprint }
  })
  const answer = fingerprintOf(completion)
  fresh.add(answer)

  return { messages: [...messages, { ...completion, fingerprint: answer }], fresh }
}

/** A memo for one conversation — see {@link SpectateMemo}. */
export const createSpectateMemo = (): SpectateMemo => {
  const emitted = new Set<string>()

  return {
    has: fingerprint => emitted.has(fingerprint),
    add: fingerprint => { emitted.add(fingerprint) },
  }
}

/**
 * Log a completed model call: every prompt message plus the completion, as one entry.
 * A tool-calling completion carries its arguments rather than its (empty) content.
 *
 * `model` is the id of the model that ANSWERED — the active rung's, not the role's primary — and
 * is put on the entry only when known, so a sink falls back to its own resolution otherwise.
 *
 * `options` (all optional — without them the entry is exactly what it always was): a `memo` scoped to
 * the conversation, so content it already emitted goes out again only as a reference, and the call's
 * `attribution`, handed to the sink unchanged.
 */
export const spectate = (spectator: LlmSpectator, callType: string, options: SpectateOptions = {}) =>
  async (
    input: ModelInputItem[],
    message: AIMessage,
    action: string,
    retries: number,
    startedAt?: number,
    model?: string,
  ) => {
    const { memo, attribution } = options
    const messages = input.map(msg => describeInput(msg, callType))
    const content = mediaUtils.redactContent(message.content)

    const completion: SpectatorEntryMessage = {
      type: message.type,
      callType,
      content: '',
      name: message.name,
      contentType: typeof message.content === 'string' ? SpectatorContentType.Text : SpectatorContentType.Json,
      usage: message.usage_metadata,
      raw: JSON.stringify({ message: mediaUtils.redactMessage(message), content, meta: message.response_metadata }),
    }

    if (message.tool_calls != null && message.tool_calls.length > 0) {
      completion.content = asText(message.tool_calls)
      completion.contentType = SpectatorContentType.ToolCall
    } else {
      completion.content = asText(content)
    }

    // Silent unless the provider reported cache activity, so it costs nothing when
    // caching is off — and is the one signal that tells a stable prefix from a broken one.
    const cache = cacheHelper.readCacheUsage(message)
    if (cacheHelper.hasCacheActivity(cache)) {
      log.debug('Prompt cache activity', {
        action, read: cache.read, written: cache.creation, writtenLong: cache.creationLong ?? 0, uncached: cache.input,
      })
    }

    const extra = attribution != null ? { attribution } : {}
    if (memo == null) {
      // Typed as the extended argument, then handed to a sink typed with the base: no field is added
      // unless the caller asked for one, so the default entry stays what it always was.
      const arg: AttributedSpectatorArgument = {
        action, retries, startedAt, messages: [...messages, completion], ...(model != null ? { model } : {}), ...extra,
      }

      return spectator.log(arg)
    }

    const logged = memoized(memo, messages, completion)
    const arg: AttributedSpectatorArgument = {
      action, retries, startedAt, messages: logged.messages, ...(model != null ? { model } : {}), ...extra,
    }
    const entry = await spectator.log(arg)
    for (const fingerprint of logged.fresh) {
      memo.add(fingerprint)
    }

    return entry
  }
