import { logger } from '@owlmeans/log'
import { PACKAGE_HTTP_RETRY_BACKOFF, PACKAGE_HTTP_RETRY_MAX_WAIT, PACKAGE_HTTP_RETRY_STATUSES } from './http/consts.js'
import type { PackageHttp, PackageHttpOptions, PackageHttpRequest } from './http/types.js'

/** The shared transport of package source adapters (registries, advisory databases, insights sources). */
export const createPackageHttp = (options: PackageHttpOptions): PackageHttp => {
  const log = logger(options.scope ?? 'package-inspector:http')
  const retryStatuses = options.retryStatuses ?? PACKAGE_HTTP_RETRY_STATUSES
  const backoff = options.backoffMs ?? PACKAGE_HTTP_RETRY_BACKOFF
  const maxWait = options.maxWaitMs ?? PACKAGE_HTTP_RETRY_MAX_WAIT

  const failure = (label: string, cause: string): Error => {
    log.debug('Package source request failed', { label, cause })
    return options.error(`${label}:${cause}`)
  }

  const causeOf = (error: unknown): string =>
    error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'timeout' : 'unreachable'

  /** The body up to `maxBytes`; past them the rest is cancelled and `truncated` set. */
  const readCapped = async (response: Response, maxBytes: number): Promise<{ bytes: Buffer, truncated: boolean }> => {
    const reader = response.body?.getReader()
    if (reader == null) {
      return { bytes: Buffer.alloc(0), truncated: false }
    }
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      if (size + value.byteLength > maxBytes) {
        chunks.push(value.subarray(0, maxBytes - size))
        await reader.cancel().catch(() => undefined)
        return { bytes: Buffer.concat(chunks), truncated: true }
      }
      size += value.byteLength
      chunks.push(value)
    }

    return { bytes: Buffer.concat(chunks), truncated: false }
  }

  /** How long to wait before retry `attempt` (0-based): the server's `retry-after`, else a doubling backoff. */
  const waitOf = (response: Response, attempt: number): number => {
    const header = response.headers.get('retry-after')
    const seconds = header != null && header.trim() !== '' ? Number(header) : Number.NaN
    const dated = header != null && Number.isNaN(seconds) ? Date.parse(header) - Date.now() : Number.NaN
    const wait = !Number.isNaN(seconds) ? seconds * 1000 : !Number.isNaN(dated) ? dated : backoff * 2 ** attempt

    return Math.min(Math.max(wait, 0), maxWait)
  }

  const initOf = (request: PackageHttpRequest | undefined, accept: string): RequestInit => {
    const post = request?.method === 'POST'
    return {
      method: post ? 'POST' : 'GET',
      headers: {
        accept, 'user-agent': options.userAgent, ...(post ? { 'content-type': 'application/json' } : {}), ...request?.headers,
      },
      ...(post ? { body: JSON.stringify(request?.body ?? null) } : {}),
      signal: AbortSignal.timeout(options.timeoutMs),
      redirect: 'follow',
    }
  }

  /** The response, retried while the server says it is throttling or briefly unavailable. */
  const send = async (url: string, label: string, request: PackageHttpRequest | undefined, accept: string): Promise<Response> => {
    const call = options.fetch ?? fetch
    for (let attempt = 0; ; attempt++) {
      let response: Response
      try {
        response = await call(url, initOf(request, accept))
      } catch (error) {
        throw failure(label, causeOf(error))
      }
      if (!retryStatuses.includes(response.status) || attempt >= options.retries) {
        return response
      }
      await response.body?.cancel().catch(() => undefined)
      const wait = waitOf(response, attempt)
      log.debug('Package source request throttled', { label, status: response.status, attempt, wait })
      await new Promise(resolve => setTimeout(resolve, wait))
    }
  }

  /** The body of a successful answer, capped; `null` for a 404. */
  const read = async (
    url: string, label: string, maxBytes: number, whole: boolean, request: PackageHttpRequest | undefined, accept: string,
  ): Promise<{ bytes: Buffer, truncated: boolean } | null> => {
    const response = await send(url, label, request, accept)
    if (response.status === 404) {
      await response.body?.cancel().catch(() => undefined)
      return null
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined)
      throw failure(label, String(response.status))
    }
    // A declared length past the cap (compressed or not) is past it decompressed too.
    const declared = Number(response.headers.get('content-length') ?? Number.NaN)
    if (whole && Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel().catch(() => undefined)
      return { bytes: Buffer.alloc(0), truncated: true }
    }
    try {
      return await readCapped(response, maxBytes)
    } catch (error) {
      throw failure(label, causeOf(error))
    }
  }

  const json: PackageHttp['json'] = async <T>(url: string, label: string, maxBytes: number, request?: PackageHttpRequest) => {
    const answer = await read(url, label, maxBytes, true, request, request?.headers?.accept ?? 'application/json')
    if (answer == null || answer.truncated) {
      return answer == null ? null : { body: null, truncated: true }
    }
    try {
      return { body: JSON.parse(answer.bytes.toString('utf8')) as T, truncated: false }
    } catch {
      throw failure(label, 'malformed')
    }
  }

  const text: PackageHttp['text'] = async (url, label, maxBytes, request) => {
    const answer = await read(url, label, maxBytes, false, request, request?.headers?.accept ?? 'application/json')

    return answer == null ? null : { body: answer.bytes.toString('utf8'), truncated: answer.truncated }
  }

  const bytes: PackageHttp['bytes'] = async (url, label, maxBytes, request) => {
    const answer = await read(url, label, maxBytes, true, request, request?.headers?.accept ?? 'application/octet-stream')
    if (answer == null || answer.truncated) {
      return answer == null ? null : { body: null, truncated: true }
    }

    return { body: new Uint8Array(answer.bytes.buffer, answer.bytes.byteOffset, answer.bytes.byteLength), truncated: false }
  }

  return { json, text, bytes }
}
