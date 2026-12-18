import { describe, expect, test } from 'bun:test'
import {
  IntegrityRule, TARGET_DIAG_SCRIPT_FILE, TARGET_DIAG_SCRIPT_PARTS, TARGET_TEST_KIT_PACKAGE, TARGET_TEST_TSCONFIG,
  TargetTestKind,
} from '../src/integrity/consts.js'
import { TARGET_INTEGRITY_FILES, TARGET_PROTECTED_FILES } from '../src/integrity/layout/consts.js'
import { targetTestTreeHelper } from '../src/integrity/test-tree.js'
import { TEST_ARTIFACTS_SIDECAR, TEST_ARTIFACTS_SIDECAR_VERSION, TestLevel } from '../src/testing/consts.js'
import type { TestArtifactsSidecar, TestIdentity } from '../src/testing/types.js'
import { StructurePartKind } from '../src/topology/structure/consts.js'
import type { StructureRef } from '../src/topology/structure/types.js'
import * as barrel from '../src/index.js'

/**
 * The test tree's vocabulary beyond the W1 names: the diagnostics script's files are protected (and never
 * required — a tree no migration has brought current still verifies), the test tree's folders, the static
 * site's browser specs, and the reference rule keeping `tests/` and the kit out of every application file.
 */
describe('viable-common - integrity, the test tree', () => {
  test('the vocabulary, through the barrel too', () => {
    expect(TARGET_DIAG_SCRIPT_FILE).toBe('scripts/viable-diag.ts')
    expect(TARGET_DIAG_SCRIPT_PARTS).toEqual(['scripts/viable-diag/types.ts', 'scripts/viable-diag/consts.ts'])
    expect(TARGET_TEST_TSCONFIG).toBe('tests/tsconfig.json')
    expect(TARGET_TEST_KIT_PACKAGE).toBe('@owlmeans/viable-test-kit')
    expect(Object.values(TargetTestKind)).toEqual(['kit', 'unit', 'integration', 'e2e', 'fixtures'])
    // The level folders ARE the levels.
    for (const level of Object.values(TestLevel)) expect(Object.values(TargetTestKind) as string[]).toContain(level)
    expect(IntegrityRule.TestReference).toBe('test-reference' as IntegrityRule)
    expect(barrel.targetTestTreeHelper).toBe(targetTestTreeHelper)
    expect(barrel.TARGET_DIAG_SCRIPT_FILE).toBe(TARGET_DIAG_SCRIPT_FILE)
  })

  test('the diagnostics script and its parts are protected, and never required', () => {
    for (const path of [TARGET_DIAG_SCRIPT_FILE, ...TARGET_DIAG_SCRIPT_PARTS]) {
      expect(TARGET_PROTECTED_FILES).toContain(path)
      expect(TARGET_INTEGRITY_FILES).not.toContain(path)
    }
    // The test files themselves are the test authors' (or class A in the library): no shape rule names them.
    expect(TARGET_PROTECTED_FILES.filter(path => path.startsWith('tests/'))).toEqual([])
  })

  test('scopes and kinds', () => {
    expect(targetTestTreeHelper.scopeOf(TestLevel.Unit)).toBe('tests/unit')
    expect(targetTestTreeHelper.scopeOf(TestLevel.E2e, 'shop')).toBe('tests/e2e/shop')
    expect(targetTestTreeHelper.kindOf('tests/kit/personas.ts')).toBe(TargetTestKind.Kit)
    expect(targetTestTreeHelper.kindOf('./tests/integration/health.test.ts')).toBe(TargetTestKind.Integration)
    expect(targetTestTreeHelper.kindOf('tests/fixtures/llm/US-1.happy.json')).toBe(TargetTestKind.Fixtures)
    expect(targetTestTreeHelper.kindOf('tests/tsconfig.json')).toBeNull()
    expect(targetTestTreeHelper.kindOf('tests/other/x.ts')).toBeNull()
    expect(targetTestTreeHelper.kindOf('sources/api/tests/unit/x.ts')).toBeNull()
  })

  test('the static site\'s browser specs are named after its part; no site, no scope', () => {
    const site: StructureRef = {
      parts: [
        { name: 'main', kind: StructurePartKind.Pair, dependsOn: [], mount: 'app', index: 0 },
        { name: 'home', kind: StructurePartKind.Site, dependsOn: [] },
      ],
    } as unknown as StructureRef
    expect(targetTestTreeHelper.siteScopeOf(site)).toBe('tests/e2e/home')
    expect(targetTestTreeHelper.siteScopeOf(null)).toBeNull()
    expect(targetTestTreeHelper.siteScopeOf({ parts: [] } as unknown as StructureRef)).toBeNull()
  })
})

describe('viable-common - integrity, the reference rule', () => {
  const rules = (path: string, text: string): string[] => targetTestTreeHelper.referencesOf(path, text).map(item => item.rule)

  test('an application file importing the kit is refused, by any import form', () => {
    for (const text of [
      `import { testKit } from '${TARGET_TEST_KIT_PACKAGE}'\n`,
      `import type { TestKit } from '${TARGET_TEST_KIT_PACKAGE}'\n`,
      `export { kit } from '${TARGET_TEST_KIT_PACKAGE}/preload/unit'\n`,
      `const kit = await import('${TARGET_TEST_KIT_PACKAGE}')\n`,
      `const kit = require("${TARGET_TEST_KIT_PACKAGE}/model")\n`,
      `import {\n  makeFake,\n  type FakeModel,\n} from '${TARGET_TEST_KIT_PACKAGE}/model'\n`,
    ]) expect(rules('sources/api/src/app/items.ts', text)).toEqual([IntegrityRule.TestReference])
  })

  test('an application file reaching the test tree is refused; one that only looks alike is not', () => {
    expect(rules('sources/api/src/app/items.ts', "import { kit } from '../../../../tests/kit/index.js'\n")).toEqual([IntegrityRule.TestReference])
    expect(rules('sources/web/src/screens/home.tsx', "import data from '../../../../tests/fixtures/files/a.json'\n")).toEqual([IntegrityRule.TestReference])
    expect(rules('sources/api/src/app/items.ts', "import { seed } from 'tests/kit/seed'\n")).toEqual([IntegrityRule.TestReference])
    // The package's own folder named `tests`, a module named like it and prose about it are no reference.
    expect(rules('sources/api/src/app/items.ts', "import { x } from '../tests/helpers.js'\n")).toEqual([])
    expect(rules('sources/api/src/app/items.ts', "import { x } from './tests-data.js'\n")).toEqual([])
    expect(rules('sources/api/src/app/items.ts', "/** never `import { kit } from '../../../../tests/kit'` */\nexport const a = 1\n// import x from '@owlmeans/viable-test-kit'\n")).toEqual([])
    expect(rules('sources/api/src/app/items.ts', "const url = 'https://example.com/tests' // import from '../../../../tests'\n")).toEqual([])
  })

  test('a comment opener inside a string, a template or a regex hides no import of the test tree', () => {
    const glob = "const pages = import.meta.glob('./pages/*.tsx')\nconst seed = await import('../../../tests/kit/seed.js')\n/** Routes. */\n"
    expect(rules('sources/web/src/routes.ts', glob)).toEqual([IntegrityRule.TestReference])
    const routes = "const api = '/api/*'\nimport { kit } from '../../../../tests/kit/index.js'\nconst re = /\\/*x/\n/* end */\n"
    expect(rules('sources/api/src/app/items.ts', routes)).toEqual([IntegrityRule.TestReference])
    const template = "const at = `${base}//x`\nimport { kit } from '../../../../tests/kit/index.js'\n"
    expect(rules('sources/api/src/app/items.ts', template)).toEqual([IntegrityRule.TestReference])
    const regex = "const re = /[/*]/g\nimport { kit } from '../../../../tests/kit/index.js'\n// */\n"
    expect(rules('sources/api/src/app/items.ts', regex)).toEqual([IntegrityRule.TestReference])
    // A division stays code, and a real comment still hides prose.
    expect(rules('sources/api/src/app/items.ts', "const half = total / 2 /* import x from '../../../../tests/kit' */\n")).toEqual([])
  })

  test('a package manifest declaring the kit is refused; the root manifest and the test tree are not judged', () => {
    const declared = JSON.stringify({ name: 'shop-api', devDependencies: { [TARGET_TEST_KIT_PACKAGE]: '^0.2.8' } })
    expect(rules('sources/api/package.json', declared)).toEqual([IntegrityRule.TestReference])
    expect(rules('package.json', declared)).toEqual([])
    expect(rules('sources/api/package.json', '{ not json')).toEqual([])
    expect(rules('tests/kit/index.ts', `import { testKit } from '${TARGET_TEST_KIT_PACKAGE}'\n`)).toEqual([])
    expect(rules('scripts/viable-diag.ts', "import x from '../tests/kit/index.js'\n")).toEqual([])
  })

  test('over a file map: every violation, each once, null entries skipped', () => {
    const found = targetTestTreeHelper.verifyReferences({
      'sources/api/src/a.ts': `import { kit } from '${TARGET_TEST_KIT_PACKAGE}'\nimport { kit as again } from '${TARGET_TEST_KIT_PACKAGE}'\n`,
      'sources/web/src/b.tsx': "import { personas } from '../../../tests/kit/personas.js'\n",
      'sources/worker/src/c.ts': null,
      'sources/common/src/d.ts': "export const ok = true\n",
    })
    expect(found.map(item => item.path)).toEqual(['sources/api/src/a.ts', 'sources/web/src/b.tsx'])
    expect(found.every(item => item.detail.length > 0)).toBe(true)
  })
})

describe('viable-common - testing, identities and the artifacts sidecar', () => {
  test('the sidecar\'s name and version, and the shapes the kit writes', () => {
    expect(TEST_ARTIFACTS_SIDECAR).toBe('artifacts.json')
    expect(TEST_ARTIFACTS_SIDECAR_VERSION).toBe(1)
    const sidecar: TestArtifactsSidecar = {
      version: TEST_ARTIFACTS_SIDECAR_VERSION,
      artifacts: [{ name: 'signs in', file: 'tests/e2e/a.test.ts', kind: 'screenshot', path: '.viable/tests/r/artifacts/a.png' }],
    }
    const identity: TestIdentity = { persona: 'owner', loginHint: 'owner', cookie: { name: 'persona', value: 'owner' }, app: 'main' }
    expect(JSON.parse(JSON.stringify(sidecar))).toEqual(sidecar)
    expect(identity.cookie?.name).toBe('persona')
    expect(barrel.TEST_ARTIFACTS_SIDECAR).toBe(TEST_ARTIFACTS_SIDECAR)
  })
})
