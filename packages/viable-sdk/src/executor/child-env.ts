import { CHILD_ENV_REGISTRY_KEYS, TEST_CHILD_ENV_DENIED, TEST_CHILD_ENV_KEYS, TEST_CHILD_ENV_PREFIXES } from './child-env/consts.js'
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
