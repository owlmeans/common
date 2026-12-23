import { describe, expect, test } from 'bun:test'
import { NO_TENANCY, ProjectArea } from '../src/areas/consts.js'
import { tenancyHelper } from '../src/areas/tenancy.js'
import type { AreaDescriptor } from '../src/areas/types.js'
import { IntegrityRule, TARGET_PACKAGES_DIR, TargetLayout, TargetPackage } from '../src/integrity/consts.js'
import { TARGET_BUILD_SCRIPTS, TARGET_ENTRY_MARKERS, TARGET_INTEGRITY_FILES } from '../src/integrity/layout/consts.js'
import { targetLayoutHelper } from '../src/integrity/layout.js'
import type { TargetFileMap, TargetIntegrityReport } from '../src/integrity/types.js'
import { targetIntegrityHelper } from '../src/integrity/verify.js'
import { TOPOLOGY_FILE } from '../src/metadata/consts.js'
import { appMapHelper } from '../src/topology/apps.js'
import type { AppMap } from '../src/topology/apps/types.js'
import { topologyCardHelper } from '../src/topology/card.js'
import { DEFAULT_TOPOLOGY } from '../src/topology/consts.js'
import { projectStructureHelper as structureHelper } from '../src/topology/structure.js'
import {
  STRUCTURE_SITE_MAIN_MOUNT, StructureIssueCode as Code, StructurePartKind as Kind,
} from '../src/topology/structure/consts.js'
import type { ProjectStructure, StructurePart } from '../src/topology/structure/types.js'
import type { TargetPackageDescriptor } from '../src/topology/types.js'
import { threeApps } from './_fixtures/apps.js'

/**
 * The static home SITE (`StructurePartKind.Site`) and the per-area organizations switch
 * (`AreaDescriptor.tenanted`): the root app (mount `''`) split from `main` (by name) — identical on
 * every map without a site — the site's structure rules, its topology and its integrity, and what an
 * area's own switch does to the project's tenancy.
 */
const ALL = [ProjectArea.User, ProjectArea.Admin, ProjectArea.Operator]
const seekers: AreaDescriptor = { key: 'seekers', kind: ProjectArea.User, segment: 'seekers', label: 'Job seekers' }
const business: AreaDescriptor = { key: 'business', kind: ProjectArea.User, segment: 'business', label: 'Businesses' }

const pair = (name: string, area: string): StructurePart => ({
  name, kind: Kind.Pair, dependsOn: ['common', 'backend'], mount: name, areas: [area], purpose: `The ${name} app.`,
})

/** A job board: the default one-app structure, a pair per audience. */
const audiences = (): ProjectStructure => {
  const base = structureHelper.defaultFor(ALL, { split: false })

  return { areas: [...base.areas, seekers, business], parts: [...base.parts, pair('seekers', 'seekers'), pair('business', 'business')] }
}

describe('viable-common - tenancy per area', () => {
  const users = { users: true, operators: false }
  const area = (kind: ProjectArea, tenanted?: boolean): AreaDescriptor =>
    ({ key: kind, kind, segment: '', ...(tenanted != null ? { tenanted } : {}) })

  test('no flag: the kind decides; false switches it off; true never switches it on; guest and admin never', () => {
    expect(tenancyHelper.tenantedAreaOf(area(ProjectArea.User), users)).toBe(true)
    expect(tenancyHelper.tenantedAreaOf(area(ProjectArea.Operator), users)).toBe(false)
    expect(tenancyHelper.tenantedAreaOf(area(ProjectArea.User, false), users)).toBe(false)
    expect(tenancyHelper.tenantedAreaOf(area(ProjectArea.Operator, true), users)).toBe(false)
    expect(tenancyHelper.tenantedAreaOf(area(ProjectArea.User, true), NO_TENANCY)).toBe(false)
    expect(tenancyHelper.tenantedAreaOf(area(ProjectArea.Guest, true), { users: true, operators: true })).toBe(false)
    expect(tenancyHelper.tenantedAreaOf(area(ProjectArea.Admin, true), { users: true, operators: true })).toBe(false)
    for (const kind of Object.values(ProjectArea)) {
      expect(tenancyHelper.tenantedAreaOf(area(kind), users)).toBe(tenancyHelper.tenantedArea(kind, users))
    }
  })

  test('forArea switches the area\'s own kind off and passes everything else through, untouched', () => {
    const both = { users: true, operators: true }
    expect(tenancyHelper.forArea(both, area(ProjectArea.User, false))).toEqual({ users: false, operators: true })
    expect(tenancyHelper.forArea(both, area(ProjectArea.Operator, false))).toEqual({ users: true, operators: false })
    expect(tenancyHelper.forArea(both, area(ProjectArea.User))).toBe(both)
    expect(tenancyHelper.forArea(both, area(ProjectArea.User, true))).toBe(both)
    expect(tenancyHelper.forArea(users, area(ProjectArea.Operator, false))).toBe(users)
    expect(tenancyHelper.forArea(both, null)).toBe(both)
    expect(tenancyHelper.forArea(NO_TENANCY, area(ProjectArea.User, false))).toBe(NO_TENANCY)
  })

  test('forAreas keeps a kind\'s flag while any of its areas is tenanted; flagOf reads the kind table', () => {
    const both = { users: true, operators: true }
    const off = (key: string, kind: ProjectArea): AreaDescriptor => ({ key, kind, segment: key, tenanted: false })
    const on = (key: string, kind: ProjectArea): AreaDescriptor => ({ key, kind, segment: key })
    expect(tenancyHelper.forAreas(both, [off('a', ProjectArea.User), on('b', ProjectArea.User)])).toBe(both)
    expect(tenancyHelper.forAreas(both, [off('a', ProjectArea.User), off('b', ProjectArea.User)]))
      .toEqual({ users: false, operators: true })
    expect(tenancyHelper.forAreas(both, [off('a', ProjectArea.User), off('o', ProjectArea.Operator)]))
      .toEqual({ users: false, operators: false })
    expect(tenancyHelper.forAreas(users, [off('o', ProjectArea.Operator), on('g', ProjectArea.Guest)])).toBe(users)
    expect(tenancyHelper.forAreas(both, [])).toBe(both)
    expect(tenancyHelper.forAreas(both, null)).toBe(both)
    for (const one of [area(ProjectArea.User, false), area(ProjectArea.Operator, false), area(ProjectArea.User)]) {
      expect(tenancyHelper.forAreas(both, [one])).toEqual(tenancyHelper.forArea(both, one))
    }
    expect(tenancyHelper.flagOf(ProjectArea.User)).toBe('users')
    expect(tenancyHelper.flagOf(ProjectArea.Operator)).toBe('operators')
    expect(tenancyHelper.flagOf(ProjectArea.Guest)).toBeNull()
    expect(tenancyHelper.flagOf(ProjectArea.Admin)).toBeNull()
  })

  test('a switch makes the areas non-standard, survives narrowing, and is refused on guest and admin', () => {
    const map = appMapHelper.legacy()
    map.areas = map.areas.map(one => one.kind === ProjectArea.User ? { ...one, tenanted: false } : one)
    expect(appMapHelper.isStandardAreas(map)).toBe(false)
    expect(appMapHelper.isLegacy(map)).toBe(false)
    expect(appMapHelper.validate(map)).toEqual([])
    expect(appMapHelper.narrow(JSON.parse(JSON.stringify(map)))?.areas.find(one => one.key === 'user')?.tenanted).toBe(false)
    const admin = appMapHelper.legacy()
    admin.areas = admin.areas.map(one => one.kind === ProjectArea.Admin ? { ...one, tenanted: false } : one)
    expect(appMapHelper.validate(admin)).toEqual(['Area "admin" carries an organizations switch — only a user or an operator area may.'])

    const structure = structureHelper.defaultFor(ALL)
    structure.areas = structure.areas.map(one => one.kind === ProjectArea.Guest ? { ...one, tenanted: true } : one)
    expect(structureHelper.validate(structure).map(issue => issue.code)).toEqual([Code.AreaTenanted])
  })
})

describe('viable-common - the root app and main', () => {
  test('every legacy and split map answers exactly what it did — root and main are the same app', () => {
    for (const map of [appMapHelper.legacy(), appMapHelper.defaultFor(ALL), threeApps()]) {
      const main = map.apps.find(app => app.name === 'main')!
      expect(appMapHelper.isRoot(main)).toBe(true)
      expect(appMapHelper.isMain(main)).toBe(true)
      expect(appMapHelper.apiEnvOf(main)).toEqual({ BACKEND_PORT: '3000', BACKEND_BASE_URL: 'api', BASE_URL: '' })
      expect(appMapHelper.webEnvOf(main)).toEqual({ BACKEND_BASE_URL: 'api', BASE_URL: '/' })
      expect(appMapHelper.healthPath(main)).toBe('/api/healtz')
      expect(appMapHelper.marker(main)).toBeNull()
    }
    expect(appMapHelper.routes(appMapHelper.claimsOf(threeApps())).map(route => route.path))
      .toEqual(['/backoffice/api', '/backoffice', '/admin/api', '/admin', '/api', '/'])
    expect(appMapHelper.packagesOf(threeApps()).map(pkg => pkg.name))
      .toEqual(['admin-api', 'admin-web', 'backoffice-api', 'backoffice-web'])
  })

  test('main under a site\'s mount: its mount\'s bases on port 3000, no marker, and the site\'s root', () => {
    const main = { name: 'main', mount: 'app', index: 0 }
    const site = { name: 'site', mount: '', index: 3 }
    expect(appMapHelper.apiEnvOf(main)).toEqual({ BACKEND_PORT: '3000', BACKEND_BASE_URL: 'app/api', BASE_URL: 'app' })
    expect(appMapHelper.webEnvOf(main)).toEqual({ BACKEND_BASE_URL: 'app/api', BASE_URL: '/app' })
    expect(appMapHelper.healthPath(main)).toBe('/app/api/healtz')
    expect(appMapHelper.marker(main)).toBeNull()
    expect(appMapHelper.isRoot(site)).toBe(true)
    expect(appMapHelper.isMain(site)).toBe(false)
    expect(appMapHelper.routes([main, site]).map(route => `${route.path}>${route.app}:${route.side}`))
      .toEqual(['/app/api>main:api', '/api>site:api', '/app>main:web', '/>site:web'])
  })

  test('main off the root validates only with a site, under a free segment', () => {
    const map: AppMap = { ...appMapHelper.legacy() }
    map.apps = [{ ...map.apps[0], mount: 'app' }]
    expect(appMapHelper.validate(map)).toEqual(['"main" must be mounted at the host\'s root (mount \'\').'])
    expect(appMapHelper.validate(map, { site: true })).toEqual([])
    expect(appMapHelper.areaUrlOf(map, ProjectArea.Guest)).toBe('/app')
    expect(appMapHelper.areaUrlOf(map, ProjectArea.User)).toBe('/app/frontoffice')
    map.apps = [{ ...map.apps[0], mount: 'api' }]
    expect(appMapHelper.validate(map, { site: true })).toEqual(['"main": the mount "/api" is reserved.'])
    map.apps = [{ ...map.apps[0], mount: '' }]
    expect(appMapHelper.validate(map, { site: true })[0]).toContain('one lower-case path segment')
  })
})

describe('viable-common - the static home site in a structure', () => {
  test('withSite adds the site at the root, moves main to /app, and takes both back', () => {
    const on = structureHelper.withSite(audiences(), true)
    expect(structureHelper.validate(on)).toEqual([])
    const site = structureHelper.siteOf(on)!
    expect(site).toMatchObject({ name: 'site', kind: Kind.Site, mount: '', dependsOn: ['common'], index: 3 })
    expect(on.parts.find(part => part.name === 'main')).toMatchObject({ mount: STRUCTURE_SITE_MAIN_MOUNT, index: 0 })
    expect(on.parts.find(part => part.name === 'seekers')?.index).toBe(1)
    expect(on.parts.find(part => part.name === 'business')?.index).toBe(2)
    expect(structureHelper.isDerived(on)).toBe(false)

    const off = structureHelper.withSite(on, false)
    expect(structureHelper.siteOf(off)).toBeNull()
    expect(off.parts.find(part => part.name === 'main')?.mount).toBe('')
    expect(structureHelper.validate(off)).toEqual([])
    expect(structureHelper.withSite(on, true, 'portal').parts.find(part => part.name === 'main')?.mount).toBe('portal')
    // A ref stays keys only.
    expect('purpose' in structureHelper.siteOf(structureHelper.withSite(structureHelper.refOf(audiences()), true))!).toBe(false)
  })

  test('the site takes the lowest free index, after the other parts, and the slot\'s taken ones are skipped', () => {
    const on = structureHelper.withSite(audiences(), true)
    const gap = { ...on, parts: on.parts.map(part => part.name === 'seekers' ? { ...part, index: 4 } : part.name === 'site' ? { ...part, index: undefined } : part) }
    expect(structureHelper.siteOf(structureHelper.normalize(gap))?.index).toBe(1)
    expect(structureHelper.siteOf(structureHelper.normalize(gap, { taken: { apps: [1] } }))?.index).toBe(3)
  })

  test('a part added beside the laid site never takes the site\'s index — the structure stays valid', () => {
    const on = structureHelper.withSite(audiences(), true)
    expect(structureHelper.siteOf(on)?.index).toBe(3)
    const added = { ...on, areas: [...on.areas, { key: 'clients', kind: ProjectArea.User, segment: 'clients', label: 'Clients' }],
      parts: [...on.parts, pair('clients', 'clients')] }
    const settled = structureHelper.normalize(added)
    expect(settled.parts.find(part => part.name === 'clients')?.index).toBe(4)
    expect(structureHelper.siteOf(settled)?.index).toBe(3)
    expect(structureHelper.validate(settled)).toEqual([])
    // The slot's taken indices still count, beside the site's.
    expect(structureHelper.normalize(added, { taken: { apps: [4] } }).parts.find(part => part.name === 'clients')?.index).toBe(5)
    // The pairs' map hands out the next index past the site's once told of it.
    expect(appMapHelper.nextIndex(structureHelper.appMapOf(on))).toBe(3)
    expect(appMapHelper.nextIndex(structureHelper.appMapOf(on), [3])).toBe(4)
  })

  test('the pairs\' map keeps its shape: main at /app, no site; it validates with the site option', () => {
    const on = structureHelper.withSite(audiences(), true)
    const map = structureHelper.appMapOf(on)
    expect(map.apps.map(app => `${app.name}@${app.mount}#${app.index}`)).toEqual(['main@app#0', 'seekers@seekers#1', 'business@business#2'])
    expect(appMapHelper.validate(map, { site: true })).toEqual([])
    expect(structureHelper.decisionFieldsOf(on, 'model', 'now').structure?.parts.some(part => part.kind === Kind.Site)).toBe(true)
  })

  test('the runtimes address the site as a web alone at the root, with no callee', () => {
    const apps = structureHelper.appsOf(structureHelper.withSite(audiences(), true))
    expect(apps.find(app => app.name === 'site')).toEqual({
      name: 'site', kind: Kind.Site, mount: '', index: 3, areas: [], sides: { web: 'site', api: null },
    })
    expect(apps.find(app => app.name === 'main')).toMatchObject({ mount: 'app', index: 0, sides: { web: 'web', api: 'api' } })
    expect(structureHelper.packagesOf({ name: 'site', kind: Kind.Site })).toEqual(['site'])
  })

  test('the rules: one site, named site, at the root, main under a free segment, no area, no callee', () => {
    const on = structureHelper.withSite(audiences(), true)
    const codes = (structure: ProjectStructure): string[] => structureHelper.validate(structure).map(issue => issue.code)
    const patch = (name: string, change: Partial<StructurePart>): ProjectStructure =>
      ({ ...on, parts: on.parts.map(part => part.name === name ? { ...part, ...change } : part) })

    expect(codes(patch('main', { mount: '' }))).toEqual([Code.SiteShape])
    expect(codes(patch('main', { mount: 'dispatcher' }))).toEqual([Code.SiteShape])
    expect(codes(patch('main', { mount: 'seekers' }))).toEqual([Code.MountDuplicate])
    expect(codes(patch('site', { mount: 'home' }))).toEqual([Code.SiteShape])
    expect(codes(patch('site', { areas: ['guest'] }))).toEqual([Code.AreasNotAllowed])
    expect(codes(patch('site', { dependsOn: ['common', 'main'] }))).toEqual([Code.EdgeKind])
    expect(codes(patch('site', { name: 'home' }))).toEqual([Code.SiteShape])
    expect(codes({ ...on, parts: [...on.parts, { ...structureHelper.siteOf(on)!, name: 'site', purpose: 'Again.' }] }))
      .toContain(Code.PartDuplicate)
    expect(codes({ ...on, parts: [...on.parts, { name: 'site', kind: Kind.Library, dependsOn: [], purpose: 'A library.' }] }))
      .toContain(Code.PartDuplicate)
    // Off the creation kinds, a site is refused like any disabled kind.
    expect(structureHelper.validate(on, { kinds: [Kind.Pair] }).map(issue => issue.code)).toEqual([Code.KindDisabled])
    // Without a site, main stays at the root as ever.
    expect(codes(structureHelper.normalize({ ...audiences(), parts: audiences().parts.map(part => part.name === 'main' ? { ...part, mount: 'app' } : part) })))
      .toEqual([Code.StockShape])
  })

  test('the topology: the site\'s package is a browser bundle tagged with its part, main\'s packages keep their names', () => {
    const topology = structureHelper.topologyOf(structureHelper.withSite(audiences(), true), DEFAULT_TOPOLOGY)
    expect(topology.packages.find(pkg => pkg.name === 'site')).toMatchObject({
      roles: ['web', 'frontend'], kind: 'bundle', dependsOn: ['common'], app: 'site', part: 'site', partKind: Kind.Site,
    })
    expect(topology.apps?.find(app => app.name === 'main')?.mount).toBe('app')
    const read = topologyCardHelper.parseTopologyMeta(JSON.parse(JSON.stringify(topologyCardHelper.topologyMeta(topology))))!
    expect(read.apps?.map(app => app.name)).toEqual(['main', 'seekers', 'business'])
    expect(appMapHelper.fromTopology(read).map(app => `${app.name}@${app.mount}`)).toEqual(['main@app', 'seekers@seekers', 'business@business'])
    expect(structureHelper.siteOf(read.structure)?.name).toBe('site')
  })
})

describe('viable-common - integrity of a tree with a site', () => {
  const SLUG = 'jobs'
  const CORE: string[] = Object.values(TargetPackage)
  const rulesOf = (pkg: TargetPackageDescriptor): string | null => {
    if (CORE.includes(pkg.name)) return pkg.name
    if (pkg.kind === 'library') return null
    if (pkg.name === 'site' || pkg.name.endsWith('-web')) return TargetPackage.Web
    return pkg.name.endsWith('-worker') ? TargetPackage.Worker : TargetPackage.Api
  }
  const manifestOf = (pkg: TargetPackageDescriptor, rules: string | null): string => JSON.stringify({
    name: targetLayoutHelper.targetPackageName(SLUG, pkg.name),
    type: 'module',
    scripts: { build: rules == null ? 'tsc -b' : TARGET_BUILD_SCRIPTS[rules] },
    dependencies: {
      ...Object.fromEntries((rules == null ? [] : targetLayoutHelper.targetManifest(TargetLayout.V2).requiredDeps[rules] ?? [])
        .map(dep => [dep, '^1.0.0'])),
      ...Object.fromEntries(pkg.dependsOn.map(dep => [targetLayoutHelper.targetPackageName(SLUG, dep), 'workspace:^'])),
    },
  })
  const staged = (): { files: TargetFileMap, dirs: string[] } => {
    const topology = structureHelper.topologyOf(structureHelper.withSite(audiences(), true), DEFAULT_TOPOLOGY)
    const files: TargetFileMap = Object.fromEntries(TARGET_INTEGRITY_FILES.map(path => [path, null]))
    files['package.json'] = JSON.stringify({ name: SLUG, type: 'module', workspaces: [`${TARGET_PACKAGES_DIR}/*`] })
    files['bunfig.toml'] = '[install]\nlinker = "hoisted"\n'
    for (const pkg of topology.packages) {
      const rules = rulesOf(pkg)
      const prefix = `${TARGET_PACKAGES_DIR}/${rules}/`
      for (const path of targetLayoutHelper.targetManifest(TargetLayout.V2).files) {
        if (!path.startsWith(prefix)) continue
        const rel = path.slice(prefix.length)
        files[`${TARGET_PACKAGES_DIR}/${pkg.name}/${rel}`] = rel === 'package.json' ? manifestOf(pkg, rules)
          : rel === 'tsconfig.json' ? '{}' : (TARGET_ENTRY_MARKERS[path] ?? ['export {}']).join('\n')
      }
    }
    files[TOPOLOGY_FILE] = `---\n${JSON.stringify(topologyCardHelper.topologyMeta(topology))}\n---\n\n# Topology\n`

    return { files, dirs: topology.packages.map(pkg => pkg.name) }
  }
  const verify = (tree: { files: TargetFileMap, dirs: string[] }): TargetIntegrityReport =>
    targetIntegrityHelper.verifyTargetShape(tree.files, { workspaceDirs: tree.dirs })
  const lines = (report: TargetIntegrityReport): string[] => report.violations.map(v => `${v.rule} ${v.path}: ${v.detail}`)

  test('the staged tree verifies clean: main off the root beside the site, the site held to main\'s web rules', () => {
    const tree = staged()
    expect(targetIntegrityHelper.readPlan(tree.files).extraFiles).toContain('sources/site/src/index.tsx')
    expect(lines(verify(tree))).toEqual([])
  })

  test('a site without renderApp, or reaching the backend, is refused', () => {
    const tree = staged()
    tree.files['sources/site/src/index.tsx'] = 'export {}'
    expect(lines(verify(tree)).some(line => line.startsWith('entry-marker sources/site/src/index.tsx'))).toBe(true)

    const reach = staged()
    const manifest = JSON.parse(reach.files['sources/site/package.json']!)
    manifest.dependencies['jobs-backend'] = 'workspace:^'
    reach.files['sources/site/package.json'] = JSON.stringify(manifest)
    expect(verify(reach).violations.filter(v => v.rule === IntegrityRule.PartDependency).map(v => v.detail))
      .toEqual(['Package "site" depends on jobs-backend, which the structure does not let the part "site" depend on.'])
  })
})
