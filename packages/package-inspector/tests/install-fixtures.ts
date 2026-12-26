import { AdvisorySeverity } from '../src/index.js'
import type { PackageFacts, PackageProjectInsight, PackageVersionFacts, PackageVersionInsight } from '../src/index.js'
import type { RecordedAdvisory, RecordedRelease } from './install-context.js'

/**
 * The clock of the install specs — the day the public facts below were recorded (npm, OSV.dev and
 * deps.dev on 2026-11-27).
 */
export const INSTALL_NOW = Date.parse('2026-11-27T12:00:00Z')

const daysAgo = (days: number): string => new Date(INSTALL_NOW - days * 86_400_000).toISOString()

const facts = (name: string, extra: Partial<PackageFacts> = {}): PackageFacts => ({
  name, installScripts: [], provenance: false, holding: false, unpublished: false, versionCount: 3, maintainerCount: 1,
  created: '2020-01-01T00:00:00.000Z', license: 'MIT',
  repository: { url: `git+https://github.com/acme/${name}.git`, web: `https://github.com/acme/${name}` },
  ...extra,
})

const release = (version: string, published: string | undefined, extra: Partial<PackageVersionFacts> = {}): PackageVersionFacts => ({
  version, ...(published != null ? { published } : {}), prerelease: version.includes('-'), ...extra,
})

/** An old, popular, verified `acme-*` package — each case below changes one fact of it. */
const sound = (name: string, extra: Partial<RecordedRelease> = {}, factsExtra: Partial<PackageFacts> = {}): RecordedRelease => ({
  downloads: 250_000,
  repository: { name, root: false },
  facts: facts(name, { latest: '1.2.0', ...factsExtra }),
  versions: [release('1.1.0', '2024-05-01T00:00:00.000Z'), release('1.2.0', '2025-01-10T00:00:00.000Z')],
  ...extra,
})

/**
 * `xlsx` and `exceljs` are their public facts of 2026-11-27 (trimmed to the last releases); the
 * `acme-*` packages are invented to isolate one install rule each.
 */
export const RELEASES: Record<string, RecordedRelease> = {
  xlsx: {
    downloads: 14_294_438,
    repository: { name: 'xlsx', root: false },
    facts: facts('xlsx', {
      description: 'SheetJS Spreadsheet data parser and writer', latest: '0.18.5', created: '2013-12-06T19:57:24.042Z', versionCount: 108,
      license: 'Apache-2.0', repository: { url: 'git://github.com/SheetJS/sheetjs.git', web: 'https://github.com/SheetJS/sheetjs' },
    }),
    versions: [
      release('0.18.3', '2022-03-03T09:09:46.088Z'), release('0.18.4', '2022-03-16T04:05:47.113Z'), release('0.18.5', '2022-03-24T14:23:09.623Z'),
    ],
  },
  exceljs: {
    downloads: 28_166_187,
    repository: { name: 'exceljs', root: false },
    facts: facts('exceljs', {
      description: 'Excel Workbook Manager - Read and Write xlsx and csv Files.', latest: '4.4.0', created: '2014-12-09T21:26:09.392Z',
      versionCount: 166, repository: { url: 'git+https://github.com/exceljs/exceljs.git', web: 'https://github.com/exceljs/exceljs' },
    }),
    versions: [
      release('4.2.1', '2021-03-09T09:06:29.443Z'), release('4.3.0', '2021-08-21T13:47:31.290Z'), release('4.4.0', '2023-10-19T19:49:55.669Z'),
      release('4.4.1-prerelease.0', '2024-12-20T09:47:36.994Z'),
    ],
  },
  'acme-sound': sound('acme-sound'),
  'acme-fresh': sound('acme-fresh', {
    versions: [
      release('1.8.0', daysAgo(60)), release('1.9.0', daysAgo(30)), release('1.9.1', daysAgo(20), { deprecated: 'broken build' }),
      release('2.0.0', daysAgo(2)), release('2.1.0-beta.1', daysAgo(1)), release('3.0.0', daysAgo(40)),
    ],
  }, { latest: '2.0.0' }),
  'acme-all-fresh': sound('acme-all-fresh', { versions: [release('0.1.0', daysAgo(3))] }, { latest: '0.1.0' }),
  'acme-malware': sound('acme-malware'),
  'acme-patched': sound('acme-patched', {
    versions: [release('3.0.0', '2025-03-01T00:00:00.000Z'), release('3.1.0', '2025-06-01T00:00:00.000Z')],
  }, { latest: '3.1.0' }),
  'acme-low-vuln': sound('acme-low-vuln'),
  'acme-npm-only': sound('acme-npm-only', {
    own: { '1.2.0': [{ id: 'GHSA-aaaa-bbbb-cccc', severity: AdvisorySeverity.Critical, malicious: false, title: 'Remote code execution' }] },
  }),
  'acme-small': sound('acme-small', { downloads: 2_000 }),
  'acme-young': sound('acme-young', { downloads: 300 }, { created: daysAgo(40) }),
  'acme-native': sound('acme-native', {
    versions: [release('1.1.0', '2024-05-01T00:00:00.000Z', { installScripts: ['install'] }), release('1.2.0', '2025-01-10T00:00:00.000Z', { installScripts: ['postinstall'] })],
  }),
  esbuild: sound('esbuild', {
    versions: [release('1.2.0', '2025-01-10T00:00:00.000Z', { installScripts: ['postinstall'] })],
  }),
  // A binary of its own with a build per C library; one that needs such a package; one build for every Linux; a tree that loops.
  'acme-pixels': sound('acme-pixels', { needs: { optional: ['@acme/pixels-darwin-arm64', '@acme/pixels-linux-x64', '@acme/pixels-linuxmusl-x64'] } }),
  'acme-canvas': sound('acme-canvas', { needs: { optional: ['@acme/canvas-linux-arm64-gnu', '@acme/canvas-linux-x64-gnu', '@acme/canvas-linux-x64-musl'] } }),
  'acme-reader': sound('acme-reader', { needs: { dependencies: ['acme-sound', 'acme-layout'], optional: ['acme-fast-path'] } }),
  'acme-layout': sound('acme-layout', { needs: { dependencies: ['acme-reader'], optional: ['acme-canvas'] } }),
  'acme-static': sound('acme-static', { needs: { dependencies: ['acme-loop'], optional: ['@acme/static-linux-x64', '@acme/static-darwin-x64', 'fsevents'] } }),
  'acme-loop': sound('acme-loop', { needs: { dependencies: ['acme-static'] } }),
  'acme-gpl': sound('acme-gpl', {}, { license: 'GPL-3.0-only' }),
  'acme-dual': sound('acme-dual', {}, { license: '(MIT OR GPL-3.0-or-later)' }),
  'acme-deprecated': sound('acme-deprecated', {}, { deprecated: 'use acme-sound' }),
  'acme-monorepo': sound('acme-monorepo', { repository: null }),
  'acme-big': sound('acme-big', {
    partial: true,
    versions: [release('5.0.0', undefined), release('5.1.0', undefined), release('5.2.0', undefined)],
  }, { latest: '5.2.0', created: undefined, partial: true }),
}

/** What the advisory database recorded: the real OSV.dev answers for xlsx, invented ones for the acme cases. */
export const ADVISORIES: RecordedAdvisory[] = [
  {
    package: 'xlsx', versions: ['0.18.3', '0.18.4', '0.18.5'], id: 'GHSA-4r6h-8v6p-xvw6', severity: AdvisorySeverity.High, malicious: false,
    title: 'Prototype Pollution in sheetJS', url: 'https://osv.dev/vulnerability/GHSA-4r6h-8v6p-xvw6', aliases: ['CVE-2023-30533'],
  },
  {
    package: 'xlsx', versions: ['0.18.3', '0.18.4', '0.18.5'], id: 'GHSA-5pgg-2g8v-p4x9', severity: AdvisorySeverity.High, malicious: false,
    title: 'SheetJS Regular Expression Denial of Service (ReDoS)', url: 'https://osv.dev/vulnerability/GHSA-5pgg-2g8v-p4x9',
  },
  { package: 'acme-malware', versions: ['1.0.3'], id: 'MAL-2026-1234', severity: AdvisorySeverity.Critical, malicious: true, title: 'Malicious code in acme-malware (npm)' },
  { package: 'acme-patched', versions: ['3.1.0'], id: 'GHSA-pppp-0000-0001', severity: AdvisorySeverity.Moderate, malicious: false },
  { package: 'acme-low-vuln', versions: ['1.2.0'], id: 'GHSA-llll-0000-0001', severity: AdvisorySeverity.Low, malicious: false },
  { package: 'acme-npm-only', versions: ['1.2.0'], id: 'GHSA-aaaa-bbbb-cccc', severity: AdvisorySeverity.Unknown, malicious: false },
]

const project = (id: string, stars: number, scorecard?: number): PackageProjectInsight => ({ id, stars, ...(scorecard != null ? { scorecard } : {}) })
const insight = (name: string, publishedAt?: string): PackageVersionInsight => ({
  ...(publishedAt != null ? { publishedAt } : {}), advisoryKeys: [], projects: [{ id: `github.com/acme/${name}`, kind: 'source', attested: false }],
})

/** What the insights source recorded: deps.dev's answers for exceljs and xlsx, invented ones for the acme cases. */
export const INSIGHT_VERSIONS: Record<string, PackageVersionInsight> = {
  'exceljs@4.4.0': {
    publishedAt: '2023-10-19T19:49:55Z', advisoryKeys: [], licenses: ['MIT'], deprecated: false,
    projects: [{ id: 'github.com/exceljs/exceljs', kind: 'issues', attested: false }, { id: 'github.com/exceljs/exceljs', kind: 'source', attested: false }],
  },
  'xlsx@0.18.5': {
    publishedAt: '2022-03-24T14:23:09Z', advisoryKeys: ['GHSA-4r6h-8v6p-xvw6', 'GHSA-5pgg-2g8v-p4x9'], licenses: ['Apache-2.0'],
    projects: [{ id: 'github.com/sheetjs/sheetjs', kind: 'source', attested: false }],
  },
  ...Object.fromEntries(Object.entries(RELEASES).filter(([name]) => name.startsWith('acme-') || name === 'esbuild').flatMap(([name, record]) =>
    (record.versions ?? []).map(entry => [`${name}@${entry.version}`, insight(name, entry.published)]))),
  'acme-monorepo@1.2.0': {
    publishedAt: '2025-01-10T00:00:00.000Z', advisoryKeys: [], provenance: true,
    projects: [{ id: 'github.com/acme/acme-monorepo', kind: 'source', attested: true }],
  },
  'acme-big@5.2.0': insight('acme-big', daysAgo(3)),
  'acme-big@5.1.0': insight('acme-big', daysAgo(50)),
  'acme-big@5.0.0': insight('acme-big', '2023-02-01T00:00:00.000Z'),
}

export const INSIGHT_PROJECTS: Record<string, PackageProjectInsight> = {
  'github.com/exceljs/exceljs': project('github.com/exceljs/exceljs', 15_517, 4),
  'github.com/sheetjs/sheetjs': project('github.com/sheetjs/sheetjs', 36_000),
  ...Object.fromEntries(Object.keys(RELEASES).filter(name => name.startsWith('acme-') || name === 'esbuild')
    .map(name => [`github.com/acme/${name}`, project(`github.com/acme/${name}`, 1_500, 7.5)])),
}
