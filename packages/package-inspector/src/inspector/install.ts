import {
  ADVISORY_SEVERITY_RANK, AdvisorySeverity, BROWSER_SIDE, DAY_MS, DEFAULT_ALLOWED_LICENSES, PACKAGE_REASON_EFFECTS, PackagePolicy, PackageReason,
  ReasonEffect,
} from '../consts.js'
import { packageLicenseHelper } from '../license.js'
import { packagePlatformHelper } from '../platforms.js'
import { packageVersionHelper } from '../versions.js'
import type {
  PackageAdvisory, PackageChosenVersion, PackageFacts, PackageFinding, PackageInstallFacts, PackageVersionFacts,
  PackageVersionInsight,
} from '../types.js'
import type { InstallRules, InstallRulesDeps } from './types.local.js'

/**
 * The install policy's rules, run after the drafting rules read the facts:
 *
 * 1. The release: the newest stable, non-deprecated version (never above the registry's latest)
 *    published at least `minReleaseAgeDays` ago; dates from the registry, else the insights source.
 *    None → `no-aged-release`.
 * 2. Advisories (every wired source, merged): `malicious` on the package or any release considered is
 *    absolute; an advisory of moderate or higher (or unknown) severity passes a release over for the
 *    next older one (≤ `maxReleaseTries`); none clean → `vulnerable`. A low one is a caution.
 * 3. `young` (< `installYoungDays` since first publish, or no date) + `low-downloads` block together.
 * 4. Install hooks block unless the name is trusted.
 * 5. A license outside the allowed list blocks.
 * 6. Vouching: an independent cited source, or ≥ `vouchDownloads` weekly + a verified repository (its
 *    manifest read and matching — or an attested source relation where it cannot be read — and the
 *    insights source knowing it) + ≥ `vouchAgeDays` since first publish.
 *    Neither → `unvouched`.
 * 7. A native binary bound to one C library, in the package or in what an installer brings with it, blocks: the
 *    tree is installed on one image and may run on another. A caution for a package of the browser.
 * 8. Reputation (OpenSSF Scorecard, stars) from the insights source: positive or caution.
 */
export const makeInstallRules = (deps: InstallRulesDeps): InstallRules => {
  const { registry, sources, thresholds, now, minReleaseAgeDays } = deps
  const versions = packageVersionHelper
  const minAge = minReleaseAgeDays * DAY_MS

  const finding = (reason: PackageReason, detail: string, effect = PACKAGE_REASON_EFFECTS[reason]): PackageFinding =>
    ({ reason, effect, detail })

  /** An advisory passes a release over: malicious, or moderate and up — an unknown severity counts as moderate. */
  const passesOver = (advisory: PackageAdvisory): boolean => advisory.malicious || advisory.severity === AdvisorySeverity.Unknown
    || ADVISORY_SEVERITY_RANK[advisory.severity] >= ADVISORY_SEVERITY_RANK[AdvisorySeverity.Moderate]

  const ageOf = (date: string | undefined): number | null => {
    const at = date != null ? Date.parse(date) : Number.NaN
    return Number.isNaN(at) ? null : Math.floor((now() - at) / DAY_MS)
  }

  /** `host/owner/name` of a repository address or project id, lowercase. */
  const projectKey = (address: string | undefined): string | null => {
    const text = (address ?? '').trim().toLowerCase().replace(/^git\+/, '').replace(/^[a-z]+:\/\//, '').replace(/^[^@/]+@/, '')
      .replace(/^www\./, '').replace(':', '/')
    const [host, owner, name] = text.split('/')
    return host != null && owner != null && name != null && host.includes('.') ? `${host}/${owner}/${name.replace(/\.git$/, '')}` : null
  }

  /** The cited sources that are not the package's own pages. */
  const independentOf = (facts: PackageFacts, cited: string[]): string[] => {
    const own = [facts.homepage, facts.repository?.web, facts.repository?.url, facts.page]
      .map(address => (address ?? '').trim().toLowerCase().replace(/^git\+/, '').replace(/[#?].*$/, '').replace(/\.git$/, '').replace(/\/+$/, ''))
      .filter(address => /^[a-z]+:\/\/[^/]+\/./.test(address))
    const repository = projectKey(facts.repository?.web ?? facts.repository?.url)

    return [...new Set(cited.map(source => source.trim()).filter(source => /^https?:\/\//i.test(source)))].filter(source => {
      const address = source.toLowerCase().replace(/[#?].*$/, '').replace(/\/+$/, '')
      return !own.some(page => address === page || address.startsWith(`${page}/`))
        && (repository == null || projectKey(address) !== repository)
    })
  }

  const judge: InstallRules['judge'] = async (input, track) => {
    const { name, facts, weekly, popular } = input
    const findings: PackageFinding[] = []
    const cache = new Map<string, PackageVersionInsight | null>()
    const install: PackageInstallFacts = {
      policy: PackagePolicy.Install, minReleaseAgeDays, considered: [], advisories: [], insight: null, project: null,
      sources: independentOf(facts, input.sources), installScripts: facts.installScripts,
    }
    const unavailable = (detail: string) => ({ findings: [finding(PackageReason.Unavailable, detail)], install })

    if (registry.versions == null) {
      return unavailable(`the ${registry.id} registry cannot list versions`)
    }
    if (!sources.hasAdvisories) {
      return unavailable('no advisory source is wired')
    }

    // 1 — the aged releases, newest first, never above the registry's latest.
    track.source = `the ${registry.id} registry`
    const listed = await registry.versions(name)
    if (listed == null) {
      return unavailable(`the ${registry.id} registry lists no versions of ${name}`)
    }
    const latest = listed.latest ?? facts.latest
    const ceiling = latest != null && !versions.prerelease(latest) ? latest : null
    const releases: PackageVersionFacts[] = listed.versions
      .filter(entry => !entry.prerelease && !versions.prerelease(entry.version) && (entry.deprecated ?? '').trim() === '')
      .filter(entry => ceiling == null || versions.compare(entry.version, ceiling) <= 0)
      .sort((a, b) => versions.compare(b.version, a.version))
    const undated = releases.some(entry => entry.published == null)
    if (undated && sources.insights == null) {
      return unavailable(`the ${registry.id} registry gives no publish dates and no insights source is wired`)
    }
    const aged: PackageVersionFacts[] = []
    let lookups = 0
    for (const release of releases) {
      if (aged.length >= thresholds.maxReleaseTries) break
      let published = release.published
      if (published == null) {
        if (lookups >= thresholds.maxDateLookups) break
        lookups++
        published = (await sources.insight(name, release.version, track, cache))?.publishedAt
      }
      const at = published != null ? Date.parse(published) : Number.NaN
      if (!Number.isNaN(at) && at <= now() - minAge) {
        aged.push({ ...release, published })
      }
    }
    if (aged.length === 0) {
      findings.push(finding(PackageReason.NoAgedRelease,
        `no stable, non-deprecated release is at least ${minReleaseAgeDays} days old${latest != null ? ` (latest ${latest})` : ''}`))
    }

    // 2 — advisories on the package and on every release considered.
    const found = await sources.advisories([{ name }, ...aged.map(release => ({ name, version: release.version }))], track)
    install.advisories = found
    const malicious = found.filter(advisory => advisory.malicious)
    if (malicious.length > 0) {
      findings.push(finding(PackageReason.Malicious, `marked malicious: ${[...new Set(malicious.map(advisory => advisory.id))].join(', ')}`))
    }
    let chosen: PackageChosenVersion | undefined
    let chosenFacts: PackageVersionFacts | undefined
    for (const release of aged) {
      const hits = found.filter(advisory => advisory.affects.version === release.version)
      const over = hits.filter(passesOver)
      install.considered.push({
        version: release.version, ...(release.published != null ? { published: release.published } : {}),
        advisories: [...new Set(over.map(advisory => advisory.id))], ...(over.length === 0 && chosen == null ? { chosen: true } : {}),
      })
      if (over.length === 0 && chosen == null) {
        chosen = { version: release.version, published: release.published! }
        chosenFacts = release
        const low = [...new Set(hits.map(advisory => advisory.id))]
        if (low.length > 0) {
          findings.push(finding(PackageReason.Vulnerable, `low-severity advisories on ${release.version}: ${low.join(', ')}`, ReasonEffect.Caution))
        }
      }
    }
    const passed = install.considered.filter(entry => entry.advisories.length > 0 && !entry.chosen)
      .filter(entry => chosen == null || versions.compare(entry.version, chosen.version) > 0)
    const listing = passed.map(entry => `${entry.version} (${entry.advisories.join(', ')})`).join('; ')
    if (aged.length > 0 && chosen == null) {
      findings.push(finding(PackageReason.Vulnerable, `every aged release asked carries an advisory: ${listing}`))
    } else if (chosen != null && passed.length > 0) {
      findings.push(finding(PackageReason.Vulnerable, `passed over ${listing}; chose ${chosen.version}`, ReasonEffect.Caution))
    }
    // The rest of install policy reads the chosen release, or the latest when none was chosen.
    install.installScripts = chosenFacts?.installScripts ?? facts.installScripts
    const subject = chosen?.version ?? latest

    // Insights: the release and its source repository.
    if (sources.insights != null && subject != null) {
      install.insight = await sources.insight(name, subject, track, cache)
      const project = install.insight?.projects.find(entry => entry.kind === 'source')
      if (project != null) {
        track.source = `the ${sources.insights.id} insights`
        install.project = await sources.insights.project(project.id)
      }
    }

    // 3 — young and hardly used.
    let firstPublished = facts.created
    if (firstPublished == null) {
      const earliest = listed.versions.map(entry => entry.published).filter((date): date is string => date != null)
        .sort((a, b) => Date.parse(a) - Date.parse(b))[0]
      firstPublished = earliest
    }
    if (firstPublished == null && sources.insights != null) {
      const oldest = [...listed.versions].sort((a, b) => versions.compare(a.version, b.version))[0]
      if (oldest != null) {
        firstPublished = (await sources.insight(name, oldest.version, track, cache))?.publishedAt
      }
    }
    const ageDays = ageOf(firstPublished)
    const young = ageDays == null || ageDays < thresholds.installYoungDays
    const low = !popular && weekly < thresholds.lowDownloads
    const risky = young && low
    const weight = risky ? ReasonEffect.Blocking : ReasonEffect.Caution
    const together = risky ? ' (young and hardly used together)' : ''
    if (young) {
      findings.push(finding(PackageReason.Young, `${ageDays != null ? `first published ${ageDays} days ago` : 'first publish date unknown'}${together}`, weight))
    }
    if (low) {
      findings.push(finding(PackageReason.LowDownloads, `${weekly} weekly downloads${together}`, weight))
    }

    // 4 — install hooks.
    if (install.installScripts.length > 0) {
      const trusted = deps.trusted.includes(name)
      findings.push(finding(PackageReason.InstallScripts,
        `runs ${install.installScripts.join(', ')} on install${trusted ? ' (a trusted name)' : ''}`,
        trusted ? ReasonEffect.Caution : ReasonEffect.Blocking))
    }

    // 5 — the license.
    if (!packageLicenseHelper.allows(facts.license, deps.licenses)) {
      findings.push(finding(PackageReason.LicenseNotAllowed, facts.license != null
        ? `license ${facts.license.slice(0, 120)} is outside ${deps.licenses === DEFAULT_ALLOWED_LICENSES ? 'MIT, ISC, BSD-2/3-Clause, Apache-2.0 and MPL-2.0' : deps.licenses.join(', ')}`
        : 'declares no license'))
    }

    // 6 — vouching.
    const project = install.project
    const declared = projectKey(facts.repository?.web ?? facts.repository?.url)
    const known = project != null && (declared == null || projectKey(`https://${project.id}`) === declared)
    // The repository's own manifest names the package — or, where it cannot be read (a monorepo root
    // without a name), a build provenance attestation ties the release to that repository.
    const attested = install.insight?.projects
      .some(entry => entry.kind === 'source' && entry.attested && projectKey(`https://${entry.id}`) === declared) ?? false
    const verified = facts.repository != null && !input.mismatch && (input.manifest != null || attested) && known
    if (install.sources.length > 0) {
      findings.push(finding(PackageReason.Cited,
        `named by ${install.sources.length} independent source${install.sources.length === 1 ? '' : 's'}: ${install.sources.slice(0, 3).join(', ')}`))
    }
    if (verified) {
      findings.push(finding(PackageReason.RepositoryVerified, `its repository ${project.id} declares it and is known to ${sources.insights?.id}`))
    }
    const vouched = install.sources.length > 0
      || (weekly >= thresholds.vouchDownloads && verified && ageDays != null && ageDays >= thresholds.vouchAgeDays)
    if (!vouched) {
      const missing = [
        ...(weekly < thresholds.vouchDownloads ? [`${weekly} weekly downloads (< ${thresholds.vouchDownloads})`] : []),
        ...(!verified ? ['no verified repository'] : []),
        ...(ageDays == null || ageDays < thresholds.vouchAgeDays ? [`first published ${ageDays ?? '?'} days ago (< ${thresholds.vouchAgeDays})`] : []),
      ]
      findings.push(finding(PackageReason.Unvouched, `no independent source names it and nothing vouches for it: ${missing.join(', ')}`))
    }

    // 7 — native binaries.
    const bound = await deps.tree.bound(name, subject)
    if (bound != null) {
      install.bound = bound
      findings.push(finding(PackageReason.PlatformBinary,
        packagePlatformHelper.phraseOf(bound.build, bound.path.length > 1 ? bound.path[bound.path.length - 1] : undefined),
        input.side === BROWSER_SIDE ? ReasonEffect.Caution : ReasonEffect.Blocking))
    }

    // 8 — reputation.
    if (project?.scorecard != null) {
      findings.push(finding(PackageReason.Scorecard, `OpenSSF Scorecard ${project.scorecard} / 10`,
        project.scorecard >= thresholds.scorecardCaution ? ReasonEffect.Positive : ReasonEffect.Caution))
    }
    if (project?.stars != null && (project.stars >= thresholds.starsPositive || project.stars < thresholds.starsCaution)) {
      findings.push(finding(PackageReason.Stars, `${project.stars} repository stars`,
        project.stars >= thresholds.starsPositive ? ReasonEffect.Positive : ReasonEffect.Caution))
    }

    if (firstPublished != null) {
      install.firstPublished = firstPublished
    }

    return { findings, ...(chosen != null ? { chosen } : {}), install }
  }

  return { judge }
}
