import type { Locator, Page } from 'playwright'
import { BROWSER_REF_PATTERN, BROWSER_REFUSED_TARGET_KEYS, BROWSER_TARGET_MAX_DEPTH } from './consts.js'
import { BrowserSessionError } from './errors.js'
import type { AriaRole, SessionSnapshot, TargetLocator } from './types.local.js'
import type { BrowserTarget } from './types.js'

/** Targets of one page as locators: a ref, a role and its name, or a label — never markup. */
export const makeTargetLocator = (page: Page, snapshot: SessionSnapshot): TargetLocator => {
  const describe: TargetLocator['describe'] = target => {
    if (target.element != null && target.element !== '') return target.element
    const inside = target.within != null && target.ref == null ? ` in ${describe(target.within)}` : ''
    if (target.ref != null) return `ref ${target.ref}`
    if (target.label != null) return `the control labelled "${target.label}"${inside}`
    if (target.name != null) return `the ${target.role} named "${target.name}"${inside}`

    return `the ${target.role}${inside}`
  }

  const check = (target: BrowserTarget, depth: number): void => {
    if (target == null || typeof target !== 'object') {
      throw new BrowserSessionError('a target is an object: { ref }, { role, name? } or { label }')
    }
    const refused = BROWSER_REFUSED_TARGET_KEYS.find(key => key in target)
    if (refused != null) {
      throw new BrowserSessionError(`"${refused}" is not accepted: address an element by a ref from the snapshot, by role and name, or by label`)
    }
    const ways = [target.ref, target.role, target.label].filter(way => way != null)
    if (ways.length !== 1) {
      throw new BrowserSessionError('a target names exactly one of ref, role (with name) or label')
    }
    for (const key of ['ref', 'role', 'name', 'label', 'element'] as const) {
      if (target[key] != null && typeof target[key] !== 'string') {
        throw new BrowserSessionError(`target.${key} must be a string`)
      }
    }
    if (target.name != null && target.role == null) throw new BrowserSessionError('target.name goes with target.role')
    if (target.ref != null && !BROWSER_REF_PATTERN.test(target.ref)) {
      throw new BrowserSessionError(`"${target.ref}" is not a snapshot ref (e5, f1e3)`)
    }
    if (target.within != null) {
      if (depth >= BROWSER_TARGET_MAX_DEPTH) {
        throw new BrowserSessionError(`within nests at most ${BROWSER_TARGET_MAX_DEPTH} levels`)
      }
      check(target.within, depth + 1)
    }
  }

  const build = (target: BrowserTarget): Locator => {
    if (target.ref != null) return page.getByRef(target.ref)
    const base = target.within != null ? build(target.within) : page
    const exact = target.exact === true
    if (target.label != null) return base.getByLabel(target.label, { exact })

    return base.getByRole(target.role as AriaRole, target.name != null ? { name: target.name, exact } : {})
  }

  const locatorOf: TargetLocator['locatorOf'] = target => {
    check(target, 0)

    return build(target)
  }

  const notFound = async (target: BrowserTarget): Promise<BrowserSessionError> => {
    if (target.ref != null) {
      return new BrowserSessionError(`${describe(target)} is not on the page any more — take a new snapshot`)
    }
    const role = target.role ?? (target.label != null ? 'textbox' : undefined)
    let gap = ''
    try {
      const unnamed = (await snapshot.unnamed()).filter(element => element.role === role)
      if (unnamed.length > 0) {
        const refs = unnamed.map(element => element.ref).filter(ref => ref != null).join(', ')
        gap = `; ${unnamed.length} ${role} element(s) on the page have no accessible name${refs !== '' ? ` (${refs})` : ''}`
          + ' — a missing accessible name is an app gap'
      }
    } catch {
      // The page went away while the hint was gathered: the plain message stands.
    }

    return new BrowserSessionError(`no ${describe(target)} on the page${gap}`)
  }

  const resolve: TargetLocator['resolve'] = async (target, timeoutMs) => {
    const locator = locatorOf(target)
    let count = await locator.count()
    // A ref names an element of the latest snapshot: one that is gone does not come back.
    if (count === 0 && target.ref != null) throw await notFound(target)
    if (count === 0) {
      try {
        await locator.first().waitFor({ state: 'attached', timeout: timeoutMs })
      } catch {
        throw await notFound(target)
      }
      count = await locator.count()
    }
    if (count > 1) {
      throw new BrowserSessionError(`${describe(target)} matches ${count} elements — use a ref from the snapshot, an exact name, or narrow it with within`)
    }

    return locator
  }

  return { locatorOf, resolve, describe }
}
