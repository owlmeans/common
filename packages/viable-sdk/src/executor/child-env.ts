import {
  CHILD_ENV_NO_PROXY_KEYS, CHILD_ENV_PROXY_KEYS, CHILD_ENV_REGISTRY_KEYS, TEST_CHILD_ENV_DENIED, TEST_CHILD_ENV_KEYS,
  TEST_CHILD_ENV_PREFIXES,
} from './child-env/consts.js'
import type { ChildEnvHelper } from './child-env/types.js'

export const createChildEnvHelper = (): ChildEnvHelper => {
  const admitted = (name: string): boolean =>
    (TEST_CHILD_ENV_KEYS.includes(name) || TEST_CHILD_ENV_PREFIXES.some(prefix => name.startsWith(prefix)))
    && !TEST_CHILD_ENV_DENIED.test(name)

  /** An http(s) URL with no user or password in it — a location, never a credential. */
  const location = (value: string): boolean => {
    try {
      const url = new URL(value)

      return (url.protocol === 'http:' || url.protocol === 'https:') && url.username === '' && url.password === ''
    } catch {
      return false
    }
  }

  /**
   * A proxy's location with its user and password cut out — `[scheme://][user[:password]@]host[:port][/…]`,
   * the scheme optional as hosts set it — or `undefined` when what is left does not read as a host.
   */
  const proxyOf = (value: string): string | undefined => {
    const trimmed = value.trim()
    const scheme = /^[a-z][a-z0-9+.-]*:\/\//i.exec(trimmed)?.[0] ?? ''
    const rest = trimmed.slice(scheme.length)
    const end = rest.search(/[/?#]/)
    const at = (end < 0 ? rest : rest.slice(0, end)).lastIndexOf('@')
    const bare = `${scheme}${at < 0 ? rest : rest.slice(at + 1)}`
    try {
      const url = new URL(scheme !== '' ? bare : `http://${bare}`)

      return url.hostname !== '' && url.username === '' && url.password === '' ? bare : undefined
    } catch {
      return undefined
    }
  }

  const over = (env: Record<string, string>, extra: Record<string, string | undefined>): Record<string, string> => {
    for (const [name, value] of Object.entries(extra)) {
      if (value === undefined) delete env[name]
      else env[name] = value
    }

    return env
  }

  const allowed = (parent: NodeJS.ProcessEnv): Record<string, string> => {
    const env: Record<string, string> = {}
    for (const [name, value] of Object.entries(parent)) {
      if (value != null && admitted(name)) env[name] = value
    }
    for (const name of CHILD_ENV_PROXY_KEYS) {
      const proxy = parent[name] != null ? proxyOf(parent[name]) : undefined
      if (proxy != null) env[name] = proxy
    }
    for (const name of CHILD_ENV_NO_PROXY_KEYS) {
      const value = parent[name]
      if (value != null) env[name] = value
    }

    return env
  }

  const compose: ChildEnvHelper['compose'] = (extra = {}, parent = process.env) => over(allowed(parent), extra)

  const composeCommand: ChildEnvHelper['composeCommand'] = (extra = {}, parent = process.env) => {
    const env = allowed(parent)
    for (const name of CHILD_ENV_REGISTRY_KEYS) {
      const value = parent[name]
      if (value != null && location(value)) env[name] = value
    }

    return over(env, extra)
  }

  return { compose, composeCommand }
}

export const childEnvHelper = createChildEnvHelper()
