import { createPinnedFetch } from '@owlmeans/file-streams/fetch'
import type { NetworkPolicyOptions, PinnedFetch } from '@owlmeans/file-streams/fetch'
import { ADDRESS_ACCEPT, ADDRESS_SCHEMES } from './address/consts.local.js'
import type { AddressReader } from './address/types.js'
import { DocumentAddressReason } from './consts.js'
import { DocumentAddressError, DocumentTextError, DocumentTooLargeError } from './errors.js'
import { ADDRESS_TIMEOUT_MS } from './limits.js'

/**
 * The network side of `readUrl`. The pinned fetch connects to the address its policy checked and checks
 * every redirect again, so a document address cannot be turned into a request to a private one.
 */
export const createAddressReader = ({ network, fetch }: { network?: NetworkPolicyOptions, fetch?: PinnedFetch }): AddressReader => {
  let pinned = fetch
  const load: PinnedFetch = (input, init) => (pinned ??= createPinnedFetch({ network: { schemes: [...ADDRESS_SCHEMES], ...network } }))(input, init)

  const addressOf = (url: string | URL): URL => {
    try {
      const address = new URL(url)
      if (ADDRESS_SCHEMES.includes(address.protocol)) return address
    } catch {
      // Refused below like any other address that is not one.
    }
    throw new DocumentAddressError(DocumentAddressReason.Url)
  }

  const nameOf = (headers: Headers, url: string): string | undefined => {
    const disposition = headers.get('content-disposition') ?? ''
    const given = /filename\*?\s*=\s*(?:UTF-8'')?"?([^";]+)/i.exec(disposition)?.[1] ?? new URL(url).pathname.split('/').pop()
    try {
      return given != null && given !== '' ? decodeURIComponent(given.trim()) : undefined
    } catch {
      return given
    }
  }

  const bodyOf = async (response: Response, maxBytes: number): Promise<Uint8Array> => {
    if (Number(response.headers.get('content-length') ?? 0) > maxBytes) {
      await response.body?.cancel()
      throw new DocumentTooLargeError('bytes')
    }
    const chunks: Uint8Array[] = []
    let size = 0
    // Leaving the loop by a throw cancels the body.
    for await (const chunk of (response.body ?? []) as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength
      if (size > maxBytes) throw new DocumentTooLargeError('bytes')
      chunks.push(chunk)
    }

    return new Uint8Array(Buffer.concat(chunks))
  }

  const read: AddressReader['read'] = async (url, { maxBytes, timeoutMs = ADDRESS_TIMEOUT_MS, signal, headers }) => {
    const address = addressOf(url)
    const deadline = AbortSignal.timeout(timeoutMs)
    try {
      const response = await load(address, {
        headers: { accept: ADDRESS_ACCEPT, ...headers },
        signal: signal != null ? AbortSignal.any([signal, deadline]) : deadline,
      })
      if (!response.ok) {
        await response.body?.cancel()
        throw new DocumentAddressError(`${DocumentAddressReason.Status}:${response.status}`)
      }
      const final = response.url !== '' ? response.url : address.href
      const bytes = await bodyOf(response, maxBytes)
      const mime = response.headers.get('content-type') ?? undefined
      const name = nameOf(response.headers, final)

      return { bytes, url: final, ...(name != null ? { name } : {}), ...(mime != null ? { mime } : {}) }
    } catch (error) {
      if (error instanceof DocumentTextError) throw error
      signal?.throwIfAborted()
      if (deadline.aborted) throw new DocumentAddressError(DocumentAddressReason.Timeout)
      const refused = (error as { refused?: boolean } | null)?.refused === true
      throw new DocumentAddressError(refused ? DocumentAddressReason.Refused : DocumentAddressReason.Unreachable)
    }
  }

  return { read }
}
