import { DEFAULT_ALLOWED_LICENSES } from './consts.js'
import type { PackageLicenseHelper } from './license/types.js'

export const createPackageLicenseHelper = (): PackageLicenseHelper => {
  const allows: PackageLicenseHelper['allows'] = (expression, allowed = DEFAULT_ALLOWED_LICENSES) => {
    const tokens = (expression ?? '').replace(/[()]/g, ' $& ').trim().split(/\s+/).filter(token => token !== '')
    if (tokens.length === 0) {
      return false
    }
    const admitted = new Set(allowed.map(id => id.toLowerCase()))
    let at = 0
    let broken = false

    // or := and ('OR' and)* ; and := atom ('AND' atom)* ; atom := '(' or ')' | id ['WITH' id]
    const atom = (): boolean => {
      const token = tokens[at++]
      if (token == null) {
        broken = true
        return false
      }
      if (token === '(') {
        const inner = or()
        if (tokens[at++] !== ')') broken = true
        return inner
      }
      if (token === ')' || /^(and|or|with)$/i.test(token)) {
        broken = true
        return false
      }
      if (tokens[at]?.toUpperCase() === 'WITH') {
        at += 2
        return false
      }
      return admitted.has(token.replace(/\+$/, '').toLowerCase())
    }
    const and = (): boolean => {
      let value = atom()
      while (tokens[at]?.toUpperCase() === 'AND') {
        at++
        value = atom() && value
      }
      return value
    }
    const or = (): boolean => {
      let value = and()
      while (tokens[at]?.toUpperCase() === 'OR') {
        at++
        value = and() || value
      }
      return value
    }

    const value = or()

    return value && !broken && at === tokens.length
  }

  return { allows }
}

export const packageLicenseHelper = createPackageLicenseHelper()
