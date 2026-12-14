import { readFileSync } from 'node:fs'
import { TestEnv } from '@owlmeans/viable-common'
import { TestKitMisconfigured } from '../errors.js'
import type { TestIdentitiesHelper, TestIdentity, TestIdentityCookie } from './types.js'

export const createTestIdentitiesHelper = (): TestIdentitiesHelper => {
  const text = (value: unknown): string | undefined => typeof value === 'string' && value !== '' ? value : undefined

  /**
   * The persona cookie: the singular `cookie`, else the `cookies` entry a browser library adds (an
   * IAM mock's older file) on the issuer's host, else its first.
   */
  const cookieOf = (entry: Record<string, unknown>, issuer?: string): Partial<TestIdentityCookie> | undefined => {
    if (entry.cookie != null && typeof entry.cookie === 'object') return entry.cookie as Partial<TestIdentityCookie>
    if (!Array.isArray(entry.cookies)) return undefined
    const cookies = (entry.cookies as unknown[])
      .filter((item): item is Partial<TestIdentityCookie> => item != null && typeof item === 'object')
    let host: string | undefined
    try {
      host = issuer != null ? new URL(issuer).hostname : undefined
    } catch {
      host = undefined
    }

    return cookies.find(item => item.domain === host) ?? cookies[0]
  }

  const identityOf = (raw: unknown): TestIdentity[] => {
    if (raw == null || typeof raw !== 'object') return []
    const entry = raw as Record<string, unknown>
    const persona = text(entry.persona) ?? text(entry.key)
    if (persona == null) return []
    const label = text(entry.label)
    const issuer = text(entry.issuer)
    const cookie = cookieOf(entry, issuer)
    const loginHint = text(entry.loginHint) ?? text(entry.login_hint)
    const app = text(entry.app)
    const email = text(entry.email)
    const name = text(entry.name)

    return [{
      persona,
      ...(label != null ? { label } : {}),
      ...(email != null ? { email } : {}),
      ...(name != null ? { name } : {}),
      ...(issuer != null ? { issuer } : {}),
      ...(loginHint != null ? { loginHint } : {}),
      ...(cookie != null && text(cookie.name) != null && typeof cookie.value === 'string'
        ? {
            cookie: {
              name: cookie.name!,
              value: cookie.value,
              ...(text(cookie.url) != null ? { url: cookie.url } : {}),
              ...(text(cookie.domain) != null ? { domain: cookie.domain } : {}),
              ...(text(cookie.path) != null ? { path: cookie.path } : {}),
            },
          }
        : {}),
      ...(app != null ? { app } : {}),
    }]
  }

  const read: TestIdentitiesHelper['read'] = path => {
    let data: unknown
    try {
      data = JSON.parse(readFileSync(path, 'utf8'))
    } catch (error) {
      throw new TestKitMisconfigured(`${TestEnv.Identities} could not be read as JSON (${error instanceof Error ? error.message : String(error)})`)
    }
    const list = Array.isArray(data)
      ? data
      : data != null && typeof data === 'object' ? (data as { identities?: unknown }).identities : undefined
    if (!Array.isArray(list)) throw new TestKitMisconfigured(`${TestEnv.Identities} holds no list of identities`)

    return list.flatMap(identityOf)
  }

  return { read }
}

export const testIdentitiesHelper = createTestIdentitiesHelper()

/** @deprecated Use `testIdentitiesHelper.read`. */
export const readTestIdentities = (path: string): TestIdentity[] => testIdentitiesHelper.read(path)
