import { describe, expect, test } from 'bun:test'
import {
  AdvisorySeverity, createPackageInspector, LockEntryVerdict, PackagePolicy, PackageReason, PackageVerdictKind, ReasonEffect,
} from '../src/index.js'
import type { PackageInspectorOptions } from '../src/index.js'
import { makeInstallRegistry, makeRecordedAdvisories, makeRecordedInsights } from './install-context.js'
import type { InstallRegistryOptions } from './install-context.js'
import { ADVISORIES, INSIGHT_PROJECTS, INSIGHT_VERSIONS, INSTALL_NOW, RELEASES } from './install-fixtures.js'
import { makeRecordedRegistry } from './context.js'
import { NOW, RECORDS } from './fixtures.js'

const installOf = (extra: Partial<PackageInspectorOptions> = {}, registry: InstallRegistryOptions = {}) => createPackageInspector({
  registry: makeInstallRegistry(RELEASES, registry), policy: 'install', now: () => INSTALL_NOW,
  advisories: makeRecordedAdvisories(ADVISORIES), insights: makeRecordedInsights(INSIGHT_VERSIONS, INSIGHT_PROJECTS), ...extra,
})

const effects = (verdict: { findings: Array<{ reason: PackageReason, effect: ReasonEffect }> }) =>
  verdict.findings.map(entry => [entry.reason, entry.effect])

describe('@owlmeans/package-inspector — install policy', () => {
  test('the drafting policy stays the default and its verdicts carry nothing new', async () => {
    const drafting = createPackageInspector({ registry: makeRecordedRegistry(RECORDS), now: () => NOW })
    expect(drafting.policy).toBe(PackagePolicy.Drafting)
    const dayjs = await drafting.inspect('dayjs', { intent: 'dates' })
    expect(Object.keys(dayjs).sort()).toEqual(['docs', 'downloads', 'facts', 'findings', 'intent', 'name', 'reasons', 'registry', 'verdict'])
  })

  test('exceljs is genuine: its latest aged release chosen, repository verified, reputation weighed', async () => {
    const verdict = await installOf().inspect('exceljs', { side: 'server' })

    expect(verdict.verdict).toBe(PackageVerdictKind.Genuine)
    expect(verdict.chosen).toEqual({ version: '4.4.0', published: '2023-10-19T19:49:55.669Z' })
    expect(verdict.side).toBe('server')
    expect(effects(verdict)).toEqual([
      [PackageReason.Scorecard, ReasonEffect.Caution],
      [PackageReason.RepositoryVerified, ReasonEffect.Positive], [PackageReason.Stars, ReasonEffect.Positive],
      [PackageReason.Popular, ReasonEffect.Positive],
    ])
    expect(verdict.install).toMatchObject({
      policy: PackagePolicy.Install, minReleaseAgeDays: 7, firstPublished: '2014-12-09T21:26:09.392Z', advisories: [],
      considered: [{ version: '4.4.0', advisories: [], chosen: true }, { version: '4.3.0', advisories: [] }, { version: '4.2.1', advisories: [] }],
      project: { id: 'github.com/exceljs/exceljs', stars: 15_517, scorecard: 4 }, installScripts: [],
    })
  })

  test('xlsx is refused: every aged release carries its two GHSA advisories', async () => {
    const verdict = await installOf().inspect('xlsx')

    expect(verdict.verdict).toBe(PackageVerdictKind.Suspicious)
    expect(verdict.chosen).toBeUndefined()
    expect(verdict.findings[0]).toEqual({
      reason: PackageReason.Vulnerable, effect: ReasonEffect.Blocking,
      detail: 'every aged release asked carries an advisory: 0.18.5 (GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9); 0.18.4 (GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9); 0.18.3 (GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9)',
    })
    expect(verdict.install?.advisories.map(advisory => advisory.id)).toEqual(expect.arrayContaining(['GHSA-4r6h-8v6p-xvw6', 'GHSA-5pgg-2g8v-p4x9']))
  })

  test('the release: newest stable, not deprecated, aged, never above latest; none aged is refused', async () => {
    const inspector = installOf()

    const fresh = await inspector.inspect('acme-fresh')
    expect([fresh.verdict, fresh.chosen?.version]).toEqual([PackageVerdictKind.Genuine, '1.9.0'])
    expect(fresh.install?.considered.map(entry => entry.version)).toEqual(['1.9.0', '1.8.0'])

    const none = await inspector.inspect('acme-all-fresh')
    expect(none.verdict).toBe(PackageVerdictKind.Suspicious)
    expect(none.findings[0]).toEqual({
      reason: PackageReason.NoAgedRelease, effect: ReasonEffect.Blocking, detail: 'no stable, non-deprecated release is at least 7 days old (latest 0.1.0)',
    })
    expect((await installOf({ minReleaseAgeDays: 1 }).inspect('acme-all-fresh')).chosen?.version).toBe('0.1.0')
  })

  test('malicious anywhere is absolute; a vulnerable newest release is passed over; low severity is a caution', async () => {
    const inspector = installOf()

    const malware = await inspector.inspect('acme-malware')
    expect([malware.verdict, malware.reasons[0], malware.findings[0].detail]).toEqual([
      PackageVerdictKind.Suspicious, PackageReason.Malicious, 'marked malicious: MAL-2026-1234',
    ])
    expect(malware.chosen).toBeUndefined()

    const patched = await inspector.inspect('acme-patched')
    expect([patched.verdict, patched.chosen?.version]).toEqual([PackageVerdictKind.Genuine, '3.0.0'])
    expect(patched.findings).toContainEqual({
      reason: PackageReason.Vulnerable, effect: ReasonEffect.Caution, detail: 'passed over 3.1.0 (GHSA-pppp-0000-0001); chose 3.0.0',
    })

    const low = await inspector.inspect('acme-low-vuln')
    expect([low.verdict, low.chosen?.version]).toEqual([PackageVerdictKind.Genuine, '1.2.0'])
    expect(low.findings).toContainEqual({ reason: PackageReason.Vulnerable, effect: ReasonEffect.Caution, detail: 'low-severity advisories on 1.2.0: GHSA-llll-0000-0001' })
  })

  test('the registry\'s own advisories merge with the database by id; an unknown severity counts as moderate', async () => {
    const verdict = await installOf().inspect('acme-npm-only')

    expect(verdict.chosen?.version).toBe('1.1.0')
    const merged = verdict.install?.advisories.find(advisory => advisory.id === 'GHSA-aaaa-bbbb-cccc' && advisory.affects.version === '1.2.0')
    expect(merged).toMatchObject({ source: 'recorded-db+recorded', severity: AdvisorySeverity.Critical, title: 'Remote code execution' })
  })

  test('vouching: a small package needs an independent cited source; its own pages do not count', async () => {
    const inspector = installOf()

    const small = await inspector.inspect('acme-small')
    expect(small.verdict).toBe(PackageVerdictKind.Suspicious)
    expect(small.findings[0]).toEqual({
      reason: PackageReason.Unvouched, effect: ReasonEffect.Blocking,
      detail: 'no independent source names it and nothing vouches for it: 2000 weekly downloads (< 10000)',
    })
    const own = await inspector.inspect('acme-small', { sources: ['https://github.com/acme/acme-small/blob/main/README.md'] })
    expect(own.reasons).toContain(PackageReason.Unvouched)
    const cited = await inspector.inspect('acme-small', { sources: ['https://blog.example.org/spreadsheets', 'https://github.com/acme/acme-small'] })
    expect([cited.verdict, cited.install?.sources]).toEqual([PackageVerdictKind.Genuine, ['https://blog.example.org/spreadsheets']])
    expect(cited.findings).toContainEqual({ reason: PackageReason.Cited, effect: ReasonEffect.Positive, detail: 'named by 1 independent source: https://blog.example.org/spreadsheets' })

    // A repository whose manifest cannot be read is verified by an attested source relation alone.
    const monorepo = await inspector.inspect('acme-monorepo')
    expect([monorepo.verdict, monorepo.reasons]).toEqual([
      PackageVerdictKind.Genuine, [PackageReason.RepositoryVerified, PackageReason.Scorecard, PackageReason.Stars, PackageReason.Provenance],
    ])
    const unattested = await installOf({ insights: makeRecordedInsights({ ...INSIGHT_VERSIONS, 'acme-monorepo@1.2.0': { advisoryKeys: [], projects: [{ id: 'github.com/acme/acme-monorepo', kind: 'source', attested: false }] } }, INSIGHT_PROJECTS) })
      .inspect('acme-monorepo')
    expect(unattested.reasons).toContain(PackageReason.Unvouched)

    // Without an insights source nothing verifies a repository: only a cited source vouches.
    const blind = await installOf({ insights: null }).inspect('acme-sound')
    expect(blind.reasons).toContain(PackageReason.Unvouched)
  })

  test('young and hardly used, unlisted install hooks, a license outside the list and deprecation block', async () => {
    const inspector = installOf({}, { trusted: ['esbuild'] })

    const young = await inspector.inspect('acme-young', { sources: ['https://blog.example.org/x'] })
    expect(effects(young).slice(0, 2)).toEqual([[PackageReason.Young, ReasonEffect.Blocking], [PackageReason.LowDownloads, ReasonEffect.Blocking]])
    expect(young.findings[0].detail).toBe('first published 40 days ago (young and hardly used together)')

    const native = await inspector.inspect('acme-native')
    expect(native.findings[0]).toEqual({ reason: PackageReason.InstallScripts, effect: ReasonEffect.Blocking, detail: 'runs postinstall on install' })
    const trusted = await inspector.inspect('esbuild')
    expect([trusted.verdict, trusted.findings[0]]).toEqual([
      PackageVerdictKind.Genuine, { reason: PackageReason.InstallScripts, effect: ReasonEffect.Caution, detail: 'runs postinstall on install (a trusted name)' },
    ])

    const gpl = await inspector.inspect('acme-gpl')
    expect(gpl.findings[0]).toEqual({
      reason: PackageReason.LicenseNotAllowed, effect: ReasonEffect.Blocking,
      detail: 'license GPL-3.0-only is outside MIT, ISC, BSD-2/3-Clause, Apache-2.0 and MPL-2.0',
    })
    expect((await inspector.inspect('acme-dual')).verdict).toBe(PackageVerdictKind.Genuine)
    expect((await installOf({ licenses: ['GPL-3.0-only'] }).inspect('acme-gpl')).reasons).not.toContain(PackageReason.LicenseNotAllowed)

    const deprecated = await inspector.inspect('acme-deprecated')
    expect(effects(deprecated)[0]).toEqual([PackageReason.Deprecated, ReasonEffect.Blocking])
  })

  test('a partial version list is dated by the insights source; without one it is unknown', async () => {
    const big = await installOf().inspect('acme-big')
    expect([big.verdict, big.chosen?.version, big.install?.firstPublished]).toEqual([PackageVerdictKind.Genuine, '5.1.0', '2023-02-01T00:00:00.000Z'])

    const blind = await installOf({ insights: null }).inspect('acme-big')
    expect([blind.verdict, blind.findings[0].detail]).toEqual([
      PackageVerdictKind.Unknown, 'the recorded registry gives no publish dates and no insights source is wired',
    ])
  })

  test('a source that cannot be asked fails closed, naming it', async () => {
    const down = await installOf({ advisories: makeRecordedAdvisories(ADVISORIES, true) }).inspect('exceljs')
    expect([down.verdict, down.reasons, down.findings[0].detail]).toEqual([
      PackageVerdictKind.Unknown, [PackageReason.Unavailable], 'the recorded-db advisories could not be asked',
    ])
    const npm = await installOf({}, { failing: 'advisories' }).inspect('exceljs')
    expect(npm.findings[0].detail).toBe('the recorded advisories could not be asked')
    const insights = await installOf({ insights: makeRecordedInsights(INSIGHT_VERSIONS, INSIGHT_PROJECTS, true) }).inspect('exceljs')
    expect(insights.findings[0].detail).toBe('the recorded-insights insights could not be asked')
    const versions = await installOf({}, { failing: 'versions' }).inspect('exceljs')
    expect(versions.findings[0].detail).toBe('the recorded registry could not be asked')

    const none = await installOf({ advisories: null }, { without: ['advisories'] }).inspect('exceljs')
    expect([none.verdict, none.findings[0].detail]).toEqual([PackageVerdictKind.Unknown, 'no advisory source is wired'])
    const unlisted = await installOf({}, { without: ['versions'] }).inspect('exceljs')
    expect(unlisted.findings[0].detail).toBe('the recorded registry cannot list versions')
  })

  test('a native binary bound to one C library blocks a server package, wherever in its tree it sits', async () => {
    const own = await installOf().inspect('acme-pixels', { side: 'server' })
    expect([own.verdict, own.findings[0]]).toEqual([PackageVerdictKind.Suspicious, {
      reason: PackageReason.PlatformBinary, effect: ReasonEffect.Blocking,
      detail: 'ships a native binary per platform (@acme/pixels-linux-x64): a tree installed on a glibc image does not run on a musl one',
    }])

    const deep = await installOf().inspect('acme-reader')
    expect(deep.verdict).toBe(PackageVerdictKind.Suspicious)
    expect(deep.install?.bound).toEqual({ path: ['acme-reader', 'acme-layout', 'acme-canvas'], build: '@acme/canvas-linux-x64-gnu' })
    expect(deep.findings[0].detail).toStartWith('brings acme-canvas, which ships a native binary per platform')

    // The browser never runs it: worth knowing, not a refusal — also when both sides are asked at once.
    const both = await installOf().inspectAll([{ name: 'acme-pixels', side: 'browser' }, { name: 'acme-pixels', side: 'server' }])
    expect(both.map(verdict => [verdict.side, verdict.verdict])).toEqual([
      ['browser', PackageVerdictKind.Genuine], ['server', PackageVerdictKind.Suspicious],
    ])
  })

  test('one build for every Linux is no binding; a looping or unreadable tree ends', async () => {
    const fixed = await installOf().inspect('acme-static')
    expect([fixed.verdict, fixed.install?.bound]).toEqual([PackageVerdictKind.Genuine, undefined])
    expect((await installOf({}, { failing: 'relations' }).inspect('acme-pixels')).verdict).toBe(PackageVerdictKind.Genuine)
    expect((await installOf({}, { without: ['relations'] }).inspect('acme-pixels')).verdict).toBe(PackageVerdictKind.Genuine)
    expect((await installOf({ thresholds: { maxTreeLookups: 2 } }).inspect('acme-reader')).verdict).toBe(PackageVerdictKind.Genuine)
  })

  test('inspectAll keeps one inspection per name and cited sources', async () => {
    const registry = makeInstallRegistry(RELEASES)
    const inspector = installOf({ registry })
    const verdicts = await inspector.inspectAll(['acme-small', { name: 'acme-small', sources: ['https://blog.example.org/x'] }, { name: 'acme-small', intent: 'x' }])
    expect(verdicts.map(verdict => [verdict.verdict, verdict.intent])).toEqual([
      [PackageVerdictKind.Suspicious, undefined], [PackageVerdictKind.Genuine, undefined], [PackageVerdictKind.Suspicious, 'x'],
    ])
    expect(registry.calls.filter(call => call === 'manifest:acme-small')).toHaveLength(2)
  })
})

describe('@owlmeans/package-inspector — auditLock', () => {
  test('malicious and high advisories block, lower ones and fresh releases are cautions, each entry dated', async () => {
    const audit = await installOf().auditLock([
      { name: 'xlsx', version: '0.18.5' }, { name: 'exceljs', version: '4.4.0' }, { name: 'acme-malware', version: '1.0.3' },
      { name: 'acme-patched', version: '3.1.0' }, { name: 'acme-fresh', version: '2.0.0' }, { name: 'exceljs', version: '4.4.0' },
    ])

    expect(audit.map(entry => [entry.name, entry.verdict, entry.malicious])).toEqual([
      ['xlsx', LockEntryVerdict.Blocking, false], ['exceljs', LockEntryVerdict.Clean, false], ['acme-malware', LockEntryVerdict.Blocking, true],
      ['acme-patched', LockEntryVerdict.Caution, false], ['acme-fresh', LockEntryVerdict.Caution, false],
    ])
    expect(audit[0].findings[0].detail).toBe('advisories of high or unknown severity: GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9')
    expect(audit[0].published).toBe('2022-03-24T14:23:09Z')
    expect(audit[3].advisories[0]).toMatchObject({ id: 'GHSA-pppp-0000-0001', effect: ReasonEffect.Caution })
    expect(audit[4].findings[0]).toMatchObject({ reason: PackageReason.Young, effect: ReasonEffect.Caution, detail: 'published 2 days ago (< 7)' })
  })

  test('an entry given with its optional names is blocked by a native build bound to one C library', async () => {
    const optional = ['@acme/sound-linux-x64-gnu', '@acme/sound-linux-x64-musl']
    const audit = await installOf().auditLock([{ name: 'acme-sound', version: '1.2.0', optional }, { name: 'acme-small', version: '1.2.0' }])
    expect(audit.map(entry => [entry.name, entry.verdict, entry.findings.map(finding => finding.reason)])).toEqual([
      ['acme-sound', LockEntryVerdict.Blocking, [PackageReason.PlatformBinary]], ['acme-small', LockEntryVerdict.Clean, []],
    ])
  })

  test('an advisory source that cannot be asked makes every entry unknown', async () => {
    const audit = await installOf({ advisories: makeRecordedAdvisories(ADVISORIES, true) }).auditLock([{ name: 'exceljs', version: '4.4.0' }])
    expect([audit[0].verdict, audit[0].findings[0].detail]).toEqual([LockEntryVerdict.Unknown, 'the recorded-db advisories could not be asked'])
  })
})
