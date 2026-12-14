import type { UsageMetadata } from '@langchain/core/messages'
import type { SpectatorContentType } from '../consts.js'
import type { LlmPurpose } from '../types.js'

/** What a caller hands to the spectator sink for a single completed model call. */
export interface SpectatorArgument {
  action: string
  retries: number
  tries?: number
  messages: SpectatorEntryMessage[]
  startedAt?: number
  /**
   * The model that ANSWERED — the active rung's own model id, which differs from the role's
   * primary once a fallback took over. Absent when the caller could not tell; a sink then falls
   * back to its own resolution.
   */
  model?: string
}

/**
 * A spectator argument as `spectate` builds it with options (`SpectateOptions` in `@owlmeans/llm`):
 * the base argument, its messages possibly memoized, plus the call's attribution. Structurally a
 * {@link SpectatorArgument}, so it reaches any sink typed with the base; a sink that persists
 * through a closed schema must declare the extra fields before it receives them.
 */
export interface AttributedSpectatorArgument extends SpectatorArgument {
  messages: SpectatorMemoMessage[]
  /**
   * Where in the caller's work this call was made — the run, attempt, step, slice, plan item and
   * phase it is billed to. Absent when the caller attributes nothing; a sink then keeps whatever
   * scope it resolves itself.
   */
  attribution?: SpectatorAttribution
}

/**
 * The caller's account of where a model call belongs, for per-item cost attribution. Every field
 * is optional and opaque to the LLM layer, which passes the object through unchanged.
 */
export interface SpectatorAttribution {
  /** The root run the call belongs to (a pipeline run id, for example). */
  rootRun?: string
  /** The attempt of the root run that made the call. */
  attempt?: number
  /** The step of the run. */
  step?: string
  /** The slice of the step (a child run, a unit of work). */
  slice?: string
  /** The plan item the call works on. */
  item?: string
  /** The phase of the work (deciding, reading, producing, verifying, fixing — the caller's vocabulary). */
  phase?: string
}

/** A stored spectator record — the argument plus the resolved call context. */
export interface SpectatorEntry extends SpectatorArgument {
  /**
   * Consumer-defined classification of the call. Open `string` so a consumer can
   * declare its own enum (e.g. `coder` / `fixer` / `general`) and stay assignable.
   */
  kind: string
  model: string
  purpose: LlmPurpose
  timestamp: number
}

/** A spectator record that has been persisted and has an identity. */
export interface SpectatorEntryLogged extends SpectatorEntry {
  id: string
}

/** One message (prompt or completion) inside a spectator entry. */
export interface SpectatorEntryMessage {
  type: string
  callType: string
  content: string
  name?: string
  contentType: SpectatorContentType
  usage?: UsageMetadata
  raw?: string
}

/** A message spectated with a memo (`SpectateMemo` in `@owlmeans/llm`): the base message plus its identity. */
export interface SpectatorMemoMessage extends SpectatorEntryMessage {
  /**
   * A stable hash of the message (sha-256, hex), set only when the call was spectated with a memo.
   * Equal fingerprints within one conversation mean the same message.
   */
  fingerprint?: string
  /**
   * `true`: this message was already emitted in full earlier in the same conversation, under the
   * same {@link fingerprint}, so `content` is empty and `raw` is absent — a reader resolves it by
   * the fingerprint. Absent on every message emitted in full.
   */
  ref?: boolean
}
