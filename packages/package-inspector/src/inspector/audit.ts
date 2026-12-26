import { logger } from '@owlmeans/log'
import {
  ADVISORY_SEVERITY_RANK, AdvisorySeverity, DAY_MS, LockEntryVerdict, PACKAGE_REASON_EFFECTS, PackageReason, REASON_EFFECT_ORDER,
  ReasonEffect,
} from '../consts.js'
import { packagePlatformHelper } from '../platforms.js'
import type { PackageAdvisory, PackageCoordinate, PackageFinding, PackageLockAdvisory, PackageLockEntry, PackageVersionInsight } from '../types.js'
import type { LockAudit, LockAuditDeps, SourceTrack } from './types.local.js'

const log = logger('package-inspector')

/**
 * The transitive audit of installed entries: every wired advisory source asked once for the batch;
 * malicious or high/critical/unknown severity blocks, low/moderate is a caution; each entry dated
 * through the insights source (else the registry's version list) — a release younger than
 * `minReleaseAgeDays` is a caution. An advisory source that cannot be asked makes every entry
 * `unknown`; a date that cannot be read is a caution. An entry given with its optional names whose native
 * build runs on one C library only blocks.
 */
export const makeLockAudit = (deps: LockAuditDeps): LockAudit => {
  const { registry, sources, now, minReleaseAgeDays } = deps

  const finding = (reason: PackageReason, detail: string, effect = PACKAGE_REASON_EFFECTS[reason]): PackageFinding =>
    ({ reason, effect, detail })

  const weigh = (advisory: PackageAdvisory): ReasonEffect => advisory.malicious || advisory.severity === AdvisorySeverity.Unknown
    || ADVISORY_SEVERITY_RANK[advisory.severity] >= ADVISORY_SEVERITY_RANK[AdvisorySeverity.High]
    ? ReasonEffect.Blocking : ReasonEffect.Caution

  const pool = async <T>(items: T[], work: (item: T) => Promise<void>): Promise<void> => {
    let next = 0
    const worker = async (): Promise<void> => {
      while (next < items.length) {
        await work(items[next++])
      }
    }
    await Promise.all(Array.from({ length: Math.min(Math.max(1, deps.concurrency), items.length) }, worker))
  }

  /** Publish dates by `name@version`; a failure leaves the entry undated and names the source. */
  const datesOf = async (entries: Array<Required<PackageCoordinate>>): Promise<{ dates: Map<string, string>, failure?: string }> => {
    const dates = new Map<string, string>()
    const track: SourceTrack = { source: '' }
    try {
      if (sources.insights != null) {
        const cache = new Map<string, PackageVersionInsight | null>()
        await pool(entries, async entry => {
          const published = (await sources.insight(entry.name, entry.version, track, cache))?.publishedAt
          if (published != null) dates.set(`${entry.name}@${entry.version}`, published)
        })
      } else if (registry.versions != null) {
        const list = registry.versions
        track.source = `the ${registry.id} registry`
        await pool([...new Set(entries.map(entry => entry.name))], async name => {
          for (const entry of (await list(name))?.versions ?? []) {
            if (entry.published != null) dates.set(`${name}@${entry.version}`, entry.published)
          }
        })
      }
      return { dates }
    } catch (error) {
      log.warn('Lock entry dates unavailable', { source: track.source, error })
      return { dates, failure: `${track.source} could not be asked` }
    }
  }

  const audit: LockAudit['audit'] = async requested => {
    const seen = new Set<string>()
    const entries: Array<Required<PackageLockEntry>> = []
    for (const entry of requested) {
      const name = entry.name.trim()
      const version = entry.version?.trim() ?? ''
      if (seen.has(`${name}@${version}`)) continue
      seen.add(`${name}@${version}`)
      entries.push({ name, version, optional: entry.optional ?? [] })
    }
    const asked = entries.filter(entry => entry.version !== '').map(({ name, version }) => ({ name, version }))
    const track: SourceTrack = { source: '' }
    let advisories: PackageAdvisory[] = []
    let failure: string | undefined = sources.hasAdvisories ? undefined : 'no advisory source is wired'
    if (failure == null && asked.length > 0) {
      try {
        advisories = await sources.advisories(asked, track)
      } catch (error) {
        log.warn('Lock audit source unavailable', { source: track.source, error })
        failure = `${track.source} could not be asked`
      }
    }
    const { dates, failure: undated } = asked.length > 0 ? await datesOf(asked) : { dates: new Map<string, string>() }

    return entries.map(entry => {
      const findings: PackageFinding[] = []
      const own: PackageLockAdvisory[] = advisories
        .filter(advisory => advisory.affects.name === entry.name && advisory.affects.version === entry.version)
        .map(advisory => ({ ...advisory, effect: weigh(advisory) }))
      const malicious = own.some(advisory => advisory.malicious)
      const published = dates.get(`${entry.name}@${entry.version}`)
      if (entry.version === '') {
        findings.push(finding(PackageReason.Unavailable, 'no version to audit'))
      } else if (failure != null) {
        findings.push(finding(PackageReason.Unavailable, failure))
      }
      if (malicious) {
        findings.push(finding(PackageReason.Malicious, `marked malicious: ${own.filter(advisory => advisory.malicious).map(advisory => advisory.id).join(', ')}`))
      }
      const blocking = own.filter(advisory => !advisory.malicious && advisory.effect === ReasonEffect.Blocking)
      const caution = own.filter(advisory => advisory.effect === ReasonEffect.Caution)
      if (blocking.length > 0) {
        findings.push(finding(PackageReason.Vulnerable, `advisories of high or unknown severity: ${blocking.map(advisory => advisory.id).join(', ')}`))
      }
      if (caution.length > 0) {
        findings.push(finding(PackageReason.Vulnerable, `low or moderate advisories: ${caution.map(advisory => advisory.id).join(', ')}`, ReasonEffect.Caution))
      }
      const bound = packagePlatformHelper.boundBuild(entry.optional)
      if (bound != null) {
        findings.push(finding(PackageReason.PlatformBinary, packagePlatformHelper.phraseOf(bound)))
      }
      const at = published != null ? Date.parse(published) : Number.NaN
      if (!Number.isNaN(at) && now() - at < minReleaseAgeDays * DAY_MS) {
        findings.push(finding(PackageReason.Young,
          `published ${Math.floor((now() - at) / DAY_MS)} days ago (< ${minReleaseAgeDays})`, ReasonEffect.Caution))
      }
      if (undated != null && published == null && entry.version !== '') {
        findings.push(finding(PackageReason.Unavailable, `publish date unknown: ${undated}`, ReasonEffect.Caution))
      }
      findings.sort((a, b) => REASON_EFFECT_ORDER.indexOf(a.effect) - REASON_EFFECT_ORDER.indexOf(b.effect))
      const verdict = findings.some(item => item.reason === PackageReason.Unavailable && item.effect === ReasonEffect.Blocking)
        ? LockEntryVerdict.Unknown
        : findings.some(item => item.effect === ReasonEffect.Blocking) ? LockEntryVerdict.Blocking
          : findings.some(item => item.effect === ReasonEffect.Caution) ? LockEntryVerdict.Caution : LockEntryVerdict.Clean

      return {
        name: entry.name, version: entry.version, verdict, malicious, advisories: own, findings,
        ...(published != null ? { published } : {}),
      }
    })
  }

  return { audit }
}
