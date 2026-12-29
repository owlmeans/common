import { GLOB_LIMITS } from './consts.local.js'
import type { SourceGlobHelper } from './types.local.js'

export const createSourceGlobHelper = (): SourceGlobHelper => {
  const countOf = (text: string, mark: string): number => text.split(mark).length - 1

  const read: SourceGlobHelper['read'] = (glob, root) => {
    const excluded = glob.startsWith('!')
    const own = (excluded ? glob.slice(1) : glob).replace(root, '').replace(/^(?:\.?\/)+/, '')
    if (own === '' || own.length > GLOB_LIMITS.chars || own.includes('..') || countOf(own, '{') > GLOB_LIMITS.groups) return null
    if (own.split('/').some(name => name !== '**' && countOf(name, '*') > GLOB_LIMITS.wildcards)) return null
    // Parentheses are names here (a route group's folder): left alone they would reach the matcher as a pattern.
    const literal = own.replace(/[()]/g, '\\$&')

    return `${excluded ? '!' : ''}${literal.includes('/') ? literal : `**/${literal}`}`
  }

  return { read }
}

export const sourceGlobHelper = createSourceGlobHelper()
