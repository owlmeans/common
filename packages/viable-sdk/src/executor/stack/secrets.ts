import {
  STACK_SECRET_ANYWHERE, STACK_SECRET_CUT, STACK_SECRET_MARK, STACK_SECRET_MIN, STACK_SECRET_NAME, STACK_SECRET_PASSWORD,
  STACK_SECRET_SWITCH, STACK_SECRET_TEXTS, STACK_SECRET_URL, STACK_SECRET_VALUE,
} from './secrets/consts.js'
import type { StackSecretUtils } from './secrets/types.js'

/** See {@link StackSecretUtils}. */
export const createStackSecretUtils = (): StackSecretUtils => {
  const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')

  /** The password of an address, as it stands there and decoded; `[]` when it has none. */
  const passwordsOf = (value: string): string[] => {
    const password = STACK_SECRET_PASSWORD.exec(value)?.[1]
    if (password == null) return []
    try {
      return [password, decodeURIComponent(password)]
    } catch {
      return [password]
    }
  }

  const of: StackSecretUtils['of'] = (env, named = []) => {
    const told = new Set(named)
    const held = Object.entries(env).filter(([name, value]) => !STACK_SECRET_SWITCH.test(value)
      && (told.has(name) || STACK_SECRET_NAME.test(name) || STACK_SECRET_URL.test(value) || STACK_SECRET_VALUE.test(value)))
    const values = held.flatMap(([, value]) => [
      value, ...passwordsOf(value), ...(value.includes('\n') ? value.split('\n').map(line => line.trim()) : []),
    ])

    return [...new Set(values)].filter(value => value.length >= STACK_SECRET_MIN)
  }

  /** What a long value is known by when its end was cut off: an address by all before its password, and by nothing without one. */
  const leadOf = (value: string): string | null => {
    if (value.length < STACK_SECRET_CUT.value) return null
    const address = /^[a-z][a-z0-9+.-]*:\/\/(?:[^\s/@:]*:(?=[^\s/@]*@))?/i.exec(value)
    if (address == null) return value.slice(0, STACK_SECRET_CUT.lead)

    return address[0].endsWith('//') ? null : address[0]
  }

  const scrubOf: StackSecretUtils['scrubOf'] = secrets => {
    const written = [...new Set(secrets.flatMap(value => [value, JSON.stringify(value).slice(1, -1)]))]
      // The longest first: a password alone would leave the rest of its connection string.
      .sort((left, right) => right.length - left.length)
      .map(value => value.length >= STACK_SECRET_ANYWHERE ? escaped(value) : `(?<!\\w)${escaped(value)}(?!\\w)`)
    const leads = [...new Set(secrets.map(leadOf).filter((lead): lead is string => lead != null))]
      .map(lead => `${escaped(lead)}[^\\s"'\\\\,;)}\\]]*`)
    const patterns = [...written, ...leads]
    const known = patterns.length > 0 ? new RegExp(patterns.join('|'), 'g') : null

    return text => STACK_SECRET_TEXTS.reduce((left, [pattern, mark]) => left.replace(pattern, mark),
      known != null ? text.replace(known, STACK_SECRET_MARK) : text)
  }

  return { of, scrubOf }
}

export const stackSecretUtils = createStackSecretUtils()
