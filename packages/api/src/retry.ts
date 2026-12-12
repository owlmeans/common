import { CanceledError } from 'axios'
import type { AxiosResponse } from 'axios'
import { AUTH_HEADER, BED255_AUTH_SCHEME } from '@owlmeans/auth-common'
import { bodyUtils } from './utils/body.js'
import { DROPPED_CODES, SAFE_METHODS, TIMEOUT_CODES, UNREACHABLE_CODES, UNSENT_CODES } from './retry/consts.js'
import { ABORTED_MESSAGE, CAUSE_DEPTH } from './retry/consts.local.js'
import type { ApiRetryHelper, NetworkFailure, RetryClassification, RetryPolicy } from './retry/types.js'
import type { Config, Context } from './types.local.js'

export const createApiRetryHelper = (): ApiRetryHelper => {
  /** The request carries a service's Ed25519 signature — a one-time nonce the receiver claims. */
  const isSigned = (headers?: Record<string, unknown>): boolean =>
    headers != null && Object.entries(headers).some(
      ([key, value]) => key.toLowerCase() === AUTH_HEADER && typeof value === 'string'
        && value.startsWith(`${BED255_AUTH_SCHEME} `)
    )

  const policyOf: ApiRetryHelper['policyOf'] = (ctx, request, method, body) => {
    const override = request.retry
    const silent = override === false
    const installed = (ctx.cfg as { http?: Config['http'] }).http?.retry
    const policy: RetryPolicy | null = silent || installed == null || installed === false ? null : installed
    const options = typeof override === 'object' && override != null ? override : undefined
    const poll = request.poll === true
    const safe = override === true || options?.idempotent === true
      || SAFE_METHODS.includes((method ?? 'GET').toUpperCase())
    // A stream cannot be read twice, and a binary upload is never worth a duplicate: one attempt.
    const retries = policy == null || poll || bodyUtils.isBinaryBody(body)
      ? 0 : Math.max(0, Math.floor(options?.retries ?? policy.retries))

    return {
      policy, retries, safe, poll, silent,
      unsentOnly: policy?.unsentOnly === true || isSigned(request.headers),
    }
  }

  const isResponse = (value: unknown): value is AxiosResponse =>
    value != null && typeof value === 'object' && !(value instanceof Error)
    && typeof (value as { status?: unknown }).status === 'number' && 'headers' in value

  /** The first transport code along an error's `cause` chain. */
  const codeOf = (error: unknown): string | undefined => {
    let current: unknown = error
    for (let depth = 0; depth < CAUSE_DEPTH && current != null && typeof current === 'object'; depth++) {
      const { code, cause } = current as { code?: unknown, cause?: unknown }
      if (typeof code === 'string' && code !== '') {
        return code
      }
      current = cause
    }

    return undefined
  }

  const classification = (
    reason: RetryClassification['reason'], transient: boolean, unsent: boolean, reportable: boolean,
    extra: Pick<RetryClassification, 'code' | 'status'> = {}
  ): RetryClassification => ({
    transient, unsent, reportable, reason,
    ...Object.fromEntries(Object.entries(extra).filter(([, value]) => value != null)),
  })

  /**
   * Any answer — a 5xx, a 429, a 408, the infrastructure's or the app's — came from a server, so the
   * connection works: final, never retried, reported as an answer.
   */
  const classifyResponse = (response: AxiosResponse): RetryClassification =>
    classification('answer', false, false, false, { status: response.status })

  const classifyError = (error: unknown): RetryClassification => {
    const code = codeOf(error)
    const message = (error as { message?: unknown } | null)?.message
    if (code === 'ERR_CANCELED' || (error as { __CANCEL__?: unknown } | null)?.__CANCEL__ === true
      || (code === 'ECONNABORTED' && message === ABORTED_MESSAGE)) {
      return classification('canceled', false, false, false, { code })
    }
    if (code == null) {
      return classification('unknown', false, false, false)
    }
    if (UNSENT_CODES.has(code)) {
      return classification('network', true, true, true, { code })
    }
    if (DROPPED_CODES.has(code)) {
      return classification('network', true, false, true, { code })
    }
    if (TIMEOUT_CODES.has(code)) {
      // The caller's own deadline: its verdict, not a sign of a shaky connection.
      return classification('timeout', false, false, false, { code })
    }
    if (UNREACHABLE_CODES.has(code)) {
      return classification('network', false, true, true, { code })
    }

    return classification('unknown', false, false, false, { code })
  }

  const classify: ApiRetryHelper['classify'] = outcome =>
    isResponse(outcome) ? classifyResponse(outcome) : classifyError(outcome)

  const shouldRetry: ApiRetryHelper['shouldRetry'] = (plan, verdict, attempt) => {
    if (plan.policy == null || attempt >= plan.retries || !verdict.transient) {
      return false
    }
    if (verdict.unsent) {
      return true
    }

    // The connection dropped after the request may have reached the server: only a safe call
    // repeats — it cannot do anything twice — and never a signed one.
    return !plan.unsentOnly && plan.safe
  }

  const delayOf: ApiRetryHelper['delayOf'] = (policy, attempt) => {
    const base = Math.min(policy.maxDelay, policy.minDelay * policy.factor ** Math.max(0, attempt))
    const spread = base * policy.jitter * (Math.random() * 2 - 1)

    return Math.max(0, Math.min(policy.maxDelay, base + spread))
  }

  const sleep: ApiRetryHelper['sleep'] = async (ms, signal) => await new Promise<void>((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(new CanceledError())
      return
    }
    const abort = (): void => {
      clearTimeout(timer)
      reject(new CanceledError())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, Math.max(0, ms))
    signal?.addEventListener('abort', abort, { once: true })
  })

  const failureOf: ApiRetryHelper['failureOf'] = (alias, verdict) => ({
    alias, reason: 'network',
    ...(verdict.code != null ? { code: verdict.code } : {}),
  } satisfies NetworkFailure)

  return { policyOf, classify, shouldRetry, delayOf, sleep, failureOf }
}

export const apiRetryHelper = createApiRetryHelper()

/**
 * Install `policy` as the context's retry policy (`cfg.http.retry`) — only when the app's config
 * names none, so `cfg.http.retry = false | RetryPolicy` always wins.
 */
export const appendApiRetry = <C extends Config, T extends Context<C>>(ctx: T, policy: RetryPolicy): T => {
  if (ctx.cfg.http?.retry === undefined) {
    ctx.cfg.http = { ...ctx.cfg.http, retry: policy }
  }

  return ctx
}
