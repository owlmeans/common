import { TestLevel } from '../testing/consts.js'
import { projectStructureHelper } from '../topology/structure.js'
import { IntegrityRule, TARGET_PACKAGES_DIR, TARGET_TEST_DIR, TARGET_TEST_KIT_PACKAGE, TargetTestKind } from './consts.js'
import { DEPENDENCY_FIELDS } from './consts.local.js'
import {
  BLOCK_COMMENT, DYNAMIC_IMPORT, LINE_COMMENT, PACKAGE_MANIFEST, SOURCE_FILE, STATIC_IMPORT,
} from './test-tree/consts.local.js'
import type { TargetTestTreeHelper } from './test-tree/types.js'
import type { IntegrityViolation } from './types.js'

export const createTargetTestTreeHelper = (): TargetTestTreeHelper => {
  const kinds = new Set<string>(Object.values(TargetTestKind))

  /** A project-relative path with `.` and `..` segments resolved; `null` when it climbs above the root. */
  const normalize = (path: string): string | null => {
    const out: string[] = []
    for (const segment of path.replace(/\\/g, '/').split('/')) {
      if (segment === '' || segment === '.') continue
      if (segment === '..') {
        if (out.length === 0) return null
        out.pop()
        continue
      }
      out.push(segment)
    }

    return out.join('/')
  }

  const inTests = (path: string | null): boolean =>
    path != null && (path === TARGET_TEST_DIR || path.startsWith(`${TARGET_TEST_DIR}/`))

  const isKit = (specifier: string): boolean =>
    specifier === TARGET_TEST_KIT_PACKAGE || specifier.startsWith(`${TARGET_TEST_KIT_PACKAGE}/`)

  /** Where an import of `from` lands: a relative specifier resolved against its directory, a rooted one as written. */
  const targetOf = (from: string, specifier: string): string | null => {
    if (specifier.startsWith('.')) return normalize(`${from.split('/').slice(0, -1).join('/')}/${specifier}`)

    return specifier.startsWith('/') ? normalize(specifier) : specifier
  }

  const specifiersOf = (text: string): string[] => {
    const code = text.replace(BLOCK_COMMENT, '').replace(LINE_COMMENT, '$1')

    return [...code.matchAll(STATIC_IMPORT), ...code.matchAll(DYNAMIC_IMPORT)].map(match => match[1]!)
  }

  const violation = (path: string, detail: string): IntegrityViolation => ({ path, rule: IntegrityRule.TestReference, detail })

  const scopeOf: TargetTestTreeHelper['scopeOf'] = (level, app) =>
    [TARGET_TEST_DIR, level, ...(app != null && app !== '' ? [app] : [])].join('/')

  const kindOf: TargetTestTreeHelper['kindOf'] = path => {
    const parts = (normalize(path) ?? '').split('/')
    if (parts.length < 3 || parts[0] !== TARGET_TEST_DIR || !kinds.has(parts[1]!)) return null

    return parts[1] as TargetTestKind
  }

  const siteScopeOf: TargetTestTreeHelper['siteScopeOf'] = structure => {
    const site = projectStructureHelper.siteOf(structure)

    return site != null ? scopeOf(TestLevel.E2e, site.name) : null
  }

  const referencesOf: TargetTestTreeHelper['referencesOf'] = (path, text) => {
    const at = normalize(path)
    if (at == null || !at.startsWith(`${TARGET_PACKAGES_DIR}/`)) return []
    if (PACKAGE_MANIFEST.test(at)) {
      let manifest: Record<string, unknown>
      try {
        manifest = JSON.parse(text) as Record<string, unknown>
      } catch {
        return []
      }
      const declared = DEPENDENCY_FIELDS.filter(field => {
        const deps = manifest[field]

        return deps != null && typeof deps === 'object' && Object.hasOwn(deps, TARGET_TEST_KIT_PACKAGE)
      })

      return declared.map(field => violation(at,
        `${at} declares ${TARGET_TEST_KIT_PACKAGE} in ${field}: the test kit is the root's dev dependency alone, never an application package's.`))
    }
    if (!SOURCE_FILE.test(at)) return []
    const out: IntegrityViolation[] = []
    const seen = new Set<string>()
    for (const specifier of specifiersOf(text)) {
      if (seen.has(specifier)) continue
      seen.add(specifier)
      if (isKit(specifier)) {
        out.push(violation(at, `${at} imports ${specifier}: the application never imports the test kit — a test imports the application, never the other way round.`))
      } else if (inTests(targetOf(at, specifier))) {
        out.push(violation(at, `${at} imports ${specifier} from the test tree (${TARGET_TEST_DIR}/): no build graph and no bundle may carry the tests.`))
      }
    }

    return out
  }

  const verifyReferences: TargetTestTreeHelper['verifyReferences'] = files =>
    Object.entries(files).flatMap(([path, text]) => text == null ? [] : referencesOf(path, text))

  return { scopeOf, kindOf, siteScopeOf, referencesOf, verifyReferences }
}

export const targetTestTreeHelper = createTargetTestTreeHelper()
