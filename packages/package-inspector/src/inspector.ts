import { logger } from '@owlmeans/log'
import {
  BROWSER_SIDE, DAY_MS, DEFAULT_ALLOWED_LICENSES, DEFAULT_AUDIT_CONCURRENCY, DEFAULT_INSPECT_CONCURRENCY, DEFAULT_INSPECTOR_THRESHOLDS,
  DEFAULT_MIN_RELEASE_AGE_DAYS, MIN_COPIED_DESCRIPTION, PACKAGE_REASON_EFFECTS, PackagePolicy, PackageReason, PackageVerdictKind,
  REASON_EFFECT_ORDER, ReasonEffect,
} from './consts.js'
import { makeLockAudit } from './inspector/audit.js'
import { makeInstallRules } from './inspector/install.js'
import { makeInspectorSources } from './inspector/sources.js'
import { makePackageTree } from './inspector/tree.js'
import type { InstallJudgement, SourceTrack } from './inspector/types.local.js'
import { packageNameHelper } from './names.js'
import type {
  PackageDocs, PackageFacts, PackageFinding, PackageInspectOptions, PackageInspector, PackageInspectorOptions,
  PackageInspectRequest, PackageVerdict, RepositoryManifest,
} from './types.js'

const log = logger('package-inspector')

/**
 * The verdict engine: whether a named package is the genuine one, from the facts one registry gives.
 * Deterministic for the same registry answers and clock. The rules, in order:
 *
 * 1. Unknown to the registry → `unknown` (`not-found`), never installable; a popular near name is
 *    offered as `lookalikeOf` (the name it most likely misspells). A registry that cannot be asked →
 *    `unknown` (`unavailable`).
 * 2. A security placeholder (`holding`) or an unpublished package → `suspicious`.
 * 3. A near name (`registry.neighbours`) with ≥ `lookalikeRatio` × the weekly downloads and at least
 *    `minTargetDownloads` → `suspicious` (`lookalike`).
 * 4. The description equal (normalised) to that of a near name with ≥ `copiedRatio` × the downloads →
 *    `suspicious` (`copied-description`).
 * 5. `young` + `low-downloads` + `install-scripts` together → `suspicious`; each alone is a caution.
 * 6. The repository's own manifest names another package → `suspicious` (`repository-mismatch`); a
 *    workspace or private root counts only when the name it declares is a near name.
 * 7. A `popular` package (≥ `popularDownloads` a week) is spared rules 3, 4 and 6; `provenance` and
 *    `popular` are positive. `deprecated` and `no-repository` are cautions only.
 *
 * The `install` policy keeps rules 1–4 and 6, makes `deprecated` blocking, always reads the
 * repository's manifest, replaces rule 5 and adds the release, advisory, license and vouching rules
 * (`inspector/install.ts`); its verdict carries `chosen` and `install`. Any wired source that cannot
 * be asked yields `unknown` with `unavailable` naming it.
 */
export const createPackageInspector = (options: PackageInspectorOptions): PackageInspector => {
  const { registry } = options
  const thresholds = Object.freeze({ ...DEFAULT_INSPECTOR_THRESHOLDS, ...options.thresholds })
  const concurrency = Math.max(1, Math.floor(options.concurrency ?? DEFAULT_INSPECT_CONCURRENCY))
  const now = options.now ?? Date.now
  const policy = options.policy === PackagePolicy.Install ? PackagePolicy.Install : PackagePolicy.Drafting
  const minReleaseAgeDays = Math.max(0, options.minReleaseAgeDays ?? DEFAULT_MIN_RELEASE_AGE_DAYS)
  const sources = makeInspectorSources({ registry, advisories: options.advisories ?? null, insights: options.insights ?? null })
  const install = policy === PackagePolicy.Install
    ? makeInstallRules({
        registry, sources, thresholds, now, minReleaseAgeDays, tree: makePackageTree({ registry, maxLookups: thresholds.maxTreeLookups }),
        trusted: options.trustedInstallScripts ?? registry.trustedInstallScripts ?? [],
        licenses: options.licenses ?? DEFAULT_ALLOWED_LICENSES,
      })
    : null
  const lock = makeLockAudit({ registry, sources, now, minReleaseAgeDays, concurrency: DEFAULT_AUDIT_CONCURRENCY })

  const finding = (reason: PackageReason, detail: string, effect = PACKAGE_REASON_EFFECTS[reason]): PackageFinding =>
    ({ reason, effect, detail })

  /** A description in comparable form: lowercase, single spaces, no trailing punctuation. */
  const comparable = (text: string | undefined): string =>
    (text ?? '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[\s.!;:,]+$/, '')

  const docsOf = (facts: PackageFacts | null): PackageDocs => ({
    ...(facts?.homepage != null ? { homepage: facts.homepage } : {}),
    ...(facts?.repository != null ? { repository: facts.repository.web ?? facts.repository.url } : {}),
    ...(facts?.page != null ? { page: facts.page } : {}),
    readme: facts?.readme != null && facts.readme.trim() !== '',
  })

  const conclude = (
    name: string, findings: PackageFinding[], facts: PackageFacts | null, downloads: number | null,
    lookalikeOf: string | undefined, asked: PackageInspectOptions, judged?: Partial<InstallJudgement>
  ): PackageVerdict => {
    const { intent, side } = asked
    const ordered = [...findings].sort((a, b) => REASON_EFFECT_ORDER.indexOf(a.effect) - REASON_EFFECT_ORDER.indexOf(b.effect))
    const reasons = ordered.map(entry => entry.reason)
    const verdict = reasons.includes(PackageReason.NotFound) || reasons.includes(PackageReason.Unavailable)
      ? PackageVerdictKind.Unknown
      : ordered.some(entry => entry.effect === ReasonEffect.Blocking) ? PackageVerdictKind.Suspicious : PackageVerdictKind.Genuine
    log.debug('Package inspected', { registry: registry.id, name, verdict, reasons })

    return {
      name,
      registry: registry.id,
      verdict,
      reasons,
      findings: ordered,
      ...(lookalikeOf != null ? { lookalikeOf } : {}),
      downloads,
      facts,
      docs: docsOf(facts),
      ...(intent != null ? { intent } : {}),
      ...(side != null ? { side } : {}),
      ...(judged?.chosen != null && verdict === PackageVerdictKind.Genuine ? { chosen: judged.chosen } : {}),
      ...(judged?.install != null ? { install: judged.install } : {}),
    }
  }

  /** The verdict over the sources' answers; a source failure propagates to `inspect`, `track` naming it. */
  const judge = async (
    name: string, asked: PackageInspectOptions, hold: (facts: PackageFacts | null) => void, track: SourceTrack,
  ): Promise<PackageVerdict> => {
    const facts = await registry.manifest(name)
    hold(facts)
    const own = facts != null ? (await registry.downloads([name]))[name] : null
    const downloads = typeof own === 'number' ? own : null
    const weekly = downloads ?? 0
    const popular = weekly >= thresholds.popularDownloads
    // A popular package is spared every rule neighbours feed: they are never asked for.
    const self = new Set([name, facts?.name ?? name])
    const neighbours = popular ? [] : [...new Set(await registry.neighbours(name))].filter(candidate => !self.has(candidate))
    const counts = neighbours.length > 0 ? await registry.downloads(neighbours) : {}
    const ranked = neighbours
      .flatMap(candidate => typeof counts[candidate] === 'number' ? [{ name: candidate, downloads: counts[candidate] }] : [])
      .sort((a, b) => b.downloads - a.downloads || a.name.localeCompare(b.name))
    const findings: PackageFinding[] = []

    if (facts == null) {
      const guess = ranked.find(candidate => candidate.downloads >= thresholds.minTargetDownloads)
      findings.push(finding(PackageReason.NotFound, `the ${registry.id} registry has no package named ${name}`))

      return conclude(name, findings, null, null, guess?.name, asked)
    }

    let lookalikeOf: string | undefined

    if (facts.holding) {
      findings.push(finding(PackageReason.Holding, 'the registry holds the name as a security placeholder'))
    }
    if (facts.unpublished) {
      findings.push(finding(PackageReason.Unpublished, 'every version was withdrawn from the registry'))
    }
    if (facts.deprecated != null && facts.deprecated.trim() !== '') {
      findings.push(finding(PackageReason.Deprecated, `deprecated: ${facts.deprecated.trim().slice(0, 200)}`,
        install != null ? ReasonEffect.Blocking : undefined))
    }

    if (!popular) {
      // Rule 3 — the most downloaded near name, far more popular than this one.
      const target = ranked[0]
      if (target != null && target.downloads >= Math.max(thresholds.lookalikeRatio * Math.max(weekly, 1), thresholds.minTargetDownloads)) {
        lookalikeOf = target.name
        findings.push(finding(PackageReason.Lookalike, `imitates ${target.name}: ${target.downloads} weekly downloads against ${weekly}`))
      }
      // Rule 4 — a description copied from a far more popular near name.
      const own = comparable(facts.description)
      if (own.length >= MIN_COPIED_DESCRIPTION) {
        const floor = Math.max(thresholds.copiedRatio * Math.max(weekly, 1), thresholds.minTargetDownloads)
        for (const candidate of ranked.filter(entry => entry.downloads >= floor).slice(0, thresholds.maxDescriptionChecks)) {
          const theirs = await registry.manifest(candidate.name)
          if (theirs != null && comparable(theirs.description) === own) {
            lookalikeOf ??= candidate.name
            findings.push(finding(PackageReason.CopiedDescription, `repeats the description of ${candidate.name} word for word`))
            break
          }
        }
      }
    }

    // Rule 5 — a young, hardly downloaded package that runs code while it is installed (the install
    // policy judges age, downloads and install hooks its own way).
    if (install == null) {
      const created = facts.created != null ? Date.parse(facts.created) : Number.NaN
      const ageDays = Number.isNaN(created) ? null : Math.floor((now() - created) / DAY_MS)
      const young = ageDays != null && ageDays < thresholds.youngDays
      const low = !popular && weekly < thresholds.lowDownloads
      const scripts = facts.installScripts.length > 0
      const risky = young && low && scripts
      const weight = risky ? ReasonEffect.Blocking : ReasonEffect.Caution
      const together = risky ? ' (young, hardly used and running install scripts together)' : ''
      if (young) {
        findings.push(finding(PackageReason.Young, `first published ${ageDays} days ago${together}`, weight))
      }
      if (low) {
        findings.push(finding(PackageReason.LowDownloads, `${weekly} weekly downloads${together}`, weight))
      }
      if (scripts) {
        findings.push(finding(PackageReason.InstallScripts, `runs ${facts.installScripts.join(', ')} on install${together}`, weight))
      }
    }

    // Rule 6 — the repository's own manifest names another package. The install policy reads it for a
    // popular package too: a verified repository is one of the things that vouch for a name.
    let manifest: RepositoryManifest | null = null
    let mismatch = false
    if (facts.repository == null) {
      findings.push(finding(PackageReason.NoRepository, 'declares no source repository'))
    } else if (!popular || install != null) {
      manifest = await registry.repositoryManifest(facts.repository).catch((error: unknown) => {
        log.debug('Repository manifest unreadable', { registry: registry.id, name, error })
        return null
      })
      const declared = manifest?.name.trim().toLowerCase()
      if (!popular && manifest != null && declared != null && declared !== '' && declared !== facts.name.toLowerCase()) {
        const near = packageNameHelper.related(declared, facts.name, thresholds.nearDistance)
        if (!manifest.root || near) {
          if (near) {
            lookalikeOf ??= declared
          }
          mismatch = true
          findings.push(finding(PackageReason.RepositoryMismatch, `its repository declares the package ${declared}`))
        }
      }
    }

    const judged = install != null
      ? await install.judge({ name, facts, weekly, popular, manifest, mismatch, sources: asked.sources ?? [], ...(asked.side != null ? { side: asked.side } : {}) }, track)
      : null
    if (judged != null) {
      findings.push(...judged.findings)
    }

    if (judged != null ? judged.install.insight?.provenance ?? facts.provenance : facts.provenance) {
      findings.push(finding(PackageReason.Provenance, 'published with a build provenance attestation'))
    }
    if (popular) {
      findings.push(finding(PackageReason.Popular, `${weekly} weekly downloads`))
    }

    return conclude(name, findings, facts, downloads, lookalikeOf, asked, judged ?? undefined)
  }

  const inspect: PackageInspector['inspect'] = async (raw, inspectOptions = {}) => {
    const name = raw.trim()
    const registrySource = `the ${registry.id} registry`
    const track: SourceTrack = { source: registrySource }
    let facts: PackageFacts | null = null
    try {
      return await judge(name, inspectOptions, held => { facts = held }, track)
    } catch (error) {
      if (track.source === registrySource) {
        log.warn('Package registry unavailable', { registry: registry.id, name, error })
      } else {
        log.warn('Package source unavailable', { registry: registry.id, source: track.source, name, error })
      }
      const unavailable = finding(PackageReason.Unavailable, `${track.source} could not be asked`)

      return conclude(name, [unavailable], facts, null, undefined, inspectOptions)
    }
  }

  /** One inspection per name — and per distinct cited sources and side, which the install policy judges by. */
  const bySide = (request: PackageInspectRequest): boolean => install != null && request.side === BROWSER_SIDE

  const keyOf = (request: PackageInspectRequest): string => {
    const cited = [...new Set(request.sources ?? [])].sort()
    const key = cited.length > 0 ? `${request.name.trim()}\u0000${cited.join('\u0001')}` : request.name.trim()

    return bySide(request) ? `${key}\u0002${BROWSER_SIDE}` : key
  }

  const inspectAll: PackageInspector['inspectAll'] = async requests => {
    const asked: PackageInspectRequest[] = requests.map(request => typeof request === 'string' ? { name: request } : request)
    const keys = [...new Map(asked.map(request => [keyOf(request), request])).entries()]
    const verdicts = new Map<string, PackageVerdict>()
    let next = 0
    const worker = async (): Promise<void> => {
      while (next < keys.length) {
        const [key, request] = keys[next++]
        verdicts.set(key, await inspect(request.name, {
          ...(request.sources != null ? { sources: request.sources } : {}),
          ...(bySide(request) ? { side: BROWSER_SIDE } : {}),
        }))
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, keys.length) }, worker))

    return asked.map(request => {
      const verdict = verdicts.get(keyOf(request)) as PackageVerdict

      return request.intent != null || request.side != null
        ? { ...verdict, ...(request.intent != null ? { intent: request.intent } : {}), ...(request.side != null ? { side: request.side } : {}) }
        : verdict
    })
  }

  const auditLock: PackageInspector['auditLock'] = async entries => await lock.audit(entries)

  return { registry: registry.id, thresholds, policy, inspect, inspectAll, auditLock }
}
