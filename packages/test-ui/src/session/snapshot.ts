import type { Page } from 'playwright'
import { TEST_TRUNCATION_MARK } from '@owlmeans/viable-common'
import { BROWSER_NAMED_ROLES, BROWSER_SNAPSHOT_TRUNCATION_HINT } from './consts.js'
import { SNAPSHOT_HIDDEN, SNAPSHOT_LINE, SNAPSHOT_REF } from './consts.local.js'
import type { SessionSnapshot } from './types.local.js'
import type { BrowserSessionBounds, BrowserSnapshot, BrowserUnnamedElement } from './types.js'

/** The page's AI-mode aria snapshots, bounded by `bounds`. */
export const makeSessionSnapshot = (page: Page, bounds: BrowserSessionBounds): SessionSnapshot => {
  const unnamedIn = (yaml: string): BrowserUnnamedElement[] => {
    const found: BrowserUnnamedElement[] = []
    // The indentation of the `aria-hidden` subtree being skipped: every deeper line is inside it.
    let hiddenAt: number | null = null
    for (const line of yaml.split('\n')) {
      const match = SNAPSHOT_LINE.exec(line)
      if (match == null) continue
      const depth = line.search(/\S/)
      if (hiddenAt != null && depth > hiddenAt) continue
      hiddenAt = null
      const [, role, rest] = match
      if (SNAPSHOT_HIDDEN.test(rest)) {
        hiddenAt = depth
        continue
      }
      if (!BROWSER_NAMED_ROLES.includes(role) || rest.startsWith(' "')) continue
      const ref = SNAPSHOT_REF.exec(rest)?.[1]
      found.push(ref != null ? { role, ref } : { role })
      if (found.length >= bounds.unnamedEntries) break
    }

    return found
  }

  const cut = (yaml: string): { yaml: string, truncated: boolean } => {
    if (yaml.length <= bounds.snapshotChars) return { yaml, truncated: false }
    const room = Math.max(0, bounds.snapshotChars - TEST_TRUNCATION_MARK.length - BROWSER_SNAPSHOT_TRUNCATION_HINT.length - 16)
    const lineEnd = yaml.lastIndexOf('\n', room)
    const kept = yaml.slice(0, lineEnd > 0 ? lineEnd : room)

    return {
      yaml: `${kept}\n${TEST_TRUNCATION_MARK} ${yaml.length - kept.length} ${BROWSER_SNAPSHOT_TRUNCATION_HINT}`,
      truncated: true,
    }
  }

  const take: SessionSnapshot['take'] = async (options = {}) => {
    const source = options.locator ?? page
    const full = await source.ariaSnapshot({
      mode: 'ai', timeout: bounds.snapshotMs, ...(options.depth != null ? { depth: options.depth } : {}),
    })
    const bounded = cut(full)
    const snapshot: BrowserSnapshot = {
      url: page.url(),
      title: await page.title(),
      yaml: bounded.yaml,
      truncated: bounded.truncated,
      chars: full.length,
      unnamed: unnamedIn(full),
    }

    return snapshot
  }

  const unnamed: SessionSnapshot['unnamed'] = async () =>
    unnamedIn(await page.ariaSnapshot({ mode: 'ai', timeout: bounds.snapshotMs }))

  return { take, unnamed }
}
