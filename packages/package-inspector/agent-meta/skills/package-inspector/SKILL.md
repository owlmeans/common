---
name: package-inspector
description: "How to use @owlmeans/package-inspector — the registry-neutral verdict engine that decides whether a package is the GENUINE one and, under the install policy, which aged, clean, vouched release an agent may install: the PackageRegistry port (manifest, downloads, neighbours, repository manifest; optional search, versions, advisories, tarball), the PackageAdvisories and PackageInsights ports, createPackageInspector → inspect/inspectAll/auditLock → PackageVerdict (verdict, reasons, findings, chosen, install facts), the drafting and install rules, packageNameHelper, packageLicenseHelper, packageVersionHelper, createPackageHttp, the context host and PackageRegistryError/PackageSourceError. Auto-invoked when verifying a package before install, detecting typosquats, malicious or vulnerable releases, auditing a lockfile diff, or writing a registry, advisory or insights adapter."
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/package-inspector

**Layer:** Domain (cross-cutting, environment-agnostic)
**Install:** `"@owlmeans/package-inspector": "^0.2.8"` in `dependencies`
**Adapters:** OwlMeans connect — `@owlmeans/package-registry-npm` (`createNpmRegistry`, `appendNpmRegistry`),
`@owlmeans/package-advisories-osv` (`createOsvAdvisories`), `@owlmeans/package-insights-depsdev` (`createDepsDevInsights`)

Answers one question before an AI agent installs a package a person named ("use the loadsh package"):
is this the genuine package, or a lookalike, a placeholder or a risky one? It judges only the
provider-neutral facts a `PackageRegistry` adapter gives it. Nothing here names a registry: no
URLs, no wire values, no document shapes — those live in the adapter.

Two policies: `drafting` (the default — "is this the genuine package?", for drafting, materials and
init; its verdicts never change) and `install` (before an agent installs: an aged, clean release is
chosen, advisories and malware block, a name nothing vouches for blocks; every wired source that cannot
be asked fails closed).

## Public API

| Symbol | Kind | Purpose |
|---|---|---|
| `createPackageInspector({ registry, thresholds?, concurrency?, now?, policy?, advisories?, insights?, minReleaseAgeDays?, trustedInstallScripts?, licenses? })` | factory | `PackageInspector`: `inspect(name, { intent?, sources?, side? })` → `PackageVerdict` (never throws), `inspectAll(Array<string \| { name, intent?, sources?, side? }>)` → verdicts in request order (each name + cited sources once, ≤ `concurrency` at a time, default 3), `auditLock(entries)` → `PackageLockAudit[]`, `policy`, `registry` (id), `thresholds` |
| `PackageRegistry` | port | `id`; `manifest(name)` → `PackageFacts \| null`; `downloads(names)` → `Record<name, number \| null>` (weekly); `neighbours(name)`; `repositoryManifest({ url, directory? })` → `{ name, root } \| null`. Optional: `search(text, { size? })` → `PackageSearchResult[]`; `versions(name)` → `PackageVersions \| null` (`{ name, latest?, versions: { version, published?, deprecated?, installScripts?, prerelease }[], partial? }`); `advisories(batch)` → `PackageAdvisory[]`; `relations(name, version?)` → `PackageRelations \| null` (`{ name, version, dependencies, optional }`, names only); `tarball(name, version)` → `PackageTarball \| null` (`{ bytes, integrity, size }`, integrity verified); `trustedInstallScripts`. `null` = nothing; throw `PackageRegistryError` only when the registry cannot be asked |
| `PackageAdvisories` | port | `id`; `query(batch: PackageCoordinate[])` → every advisory affecting each `{ name, version? }` (no version = the whole package); throws `PackageSourceError` |
| `PackageInsights` | port | `id`; `version(name, version)` → `{ publishedAt?, advisoryKeys, projects: { id, kind: 'source' \| 'issues' \| 'other', attested }[], deprecated?, licenses?, provenance? } \| null`; `project(id)` → `{ id, stars?, forks?, openIssues?, scorecard?, license?, description? } \| null` |
| `PackageAdvisory` | interface | `id` (GHSA when the source has one — sources merge by it), `source`, `severity` (`AdvisorySeverity`), `malicious`, `title?`, `url?`, `affects` (`{ name, version? }`), `range?`, `aliases?` |
| `PackageFacts` | interface | `name`, `description?`, `latest?`, `created?`, `modified?`, `versionCount?`, `maintainerCount?`, `deprecated?`, `installScripts` (hook names), `repository?` (`{ url, directory?, web? }`), `homepage?`, `license?`, `page?`, `provenance`, `holding`, `unpublished`, `readme?`, `readmeTruncated?`, `entry?` (`PackageEntry`), `partial?` |
| `PackageVerdict` | interface | `name`, `registry`, `verdict`, `reasons`, `findings` (`{ reason, effect, detail }`), `lookalikeOf?`, `downloads`, `facts`, `docs` (`{ homepage?, repository?, page?, readme }`), `intent?`, `side?`; install policy: `chosen?` (`{ version, published }`, only on a genuine verdict) and `install?` (`PackageInstallFacts`: `minReleaseAgeDays`, `firstPublished?`, `considered[]` (`{ version, published?, advisories, chosen? }`), `advisories`, `insight`, `project`, `sources` (the independent ones), `installScripts`) |
| `PackageLockAudit` | interface | `{ name, version, verdict: LockEntryVerdict, malicious, advisories: (PackageAdvisory & { effect })[], published?, findings }` |
| `PackageVerdictKind`, `PackagePolicy`, `AdvisorySeverity`, `LockEntryVerdict` | enums | `genuine`/`suspicious`/`unknown`; `drafting`/`install`; `low`/`moderate`/`high`/`critical`/`unknown`; `clean`/`caution`/`blocking`/`unknown` |
| `PackageReason` | enum | drafting: `not-found`, `unavailable`, `holding`, `unpublished`, `deprecated`, `lookalike`, `copied-description`, `young`, `low-downloads`, `install-scripts`, `no-repository`, `repository-mismatch`, `provenance`, `popular`; install: `no-aged-release`, `malicious`, `vulnerable`, `unvouched`, `license-not-allowed`, `platform-binary`, `cited`, `repository-verified`, `scorecard`, `stars` |
| `ReasonEffect`, `PACKAGE_REASON_EFFECTS`, `REASON_EFFECT_ORDER`, `ADVISORY_SEVERITY_RANK` | enum, const | `blocking` / `caution` / `positive`, each reason's default weight, the listing order, severity ranks |
| `DEFAULT_INSPECTOR_THRESHOLDS` (`PackageInspectorThresholds`) | const | `lookalikeRatio` 100, `copiedRatio` 10, `minTargetDownloads` 10 000, `popularDownloads` 1 000 000, `lowDownloads` 1 000, `youngDays` 30, `maxDescriptionChecks` 3, `nearDistance` 2; install: `installYoungDays` 90, `vouchDownloads` 10 000, `vouchAgeDays` 90, `maxReleaseTries` 5, `maxDateLookups` 8, `scorecardCaution` 5, `starsPositive` 1 000, `starsCaution` 20 |
| `DEFAULT_MIN_RELEASE_AGE_DAYS`, `DEFAULT_ALLOWED_LICENSES`, `DEFAULT_INSPECT_CONCURRENCY`, `DEFAULT_AUDIT_CONCURRENCY`, `MIN_COPIED_DESCRIPTION`, `DAY_MS` | const | 7; MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, MPL-2.0; 3; 4; 12 chars; one day in ms |
| `packageNameHelper` / `createPackageNameHelper()` | helper | `split`, `isValid`, `distance` (unrestricted Damerau-Levenshtein), `normalise`, `stem`, `related(a, b, max?)`, `variants(name, { limit? })` |
| `packageLicenseHelper` / `createPackageLicenseHelper()` | helper | `allows(expression, allowed?)` — SPDX `OR`/`AND`/parentheses; `WITH`, unknown ids, `UNLICENSED`, `SEE LICENSE IN` refused |
| `packageVersionHelper` / `createPackageVersionHelper()` | helper | `parse` → `PackageSemver \| null`, `compare` (semver precedence), `prerelease` (a prerelease or not a version) |
| `packagePlatformHelper` / `createPackagePlatformHelper()` | helper | `boundBuild(names)` → the native build of one package's optional dependencies that runs on one C library only, or `null`; `isBuild(name)`; `phraseOf(build, holder?)` |
| `createPackageHttp({ fetch?, timeoutMs, userAgent, retries, error, scope?, retryStatuses?, backoffMs?, maxWaitMs? })` | helper | The adapters' shared transport (`PackageHttp`): `json`/`text`/`bytes(url, label, maxBytes, { method?, body?, headers? }?)` → `{ body, truncated } \| null` (404); retries 429/502–504 after `retry-after`; failures throw `error('<label>:<status\|timeout\|unreachable\|malformed>')`. `PACKAGE_HTTP_RETRY_*` consts, `PackageFetch` |
| `PACKAGE_NAME_*`, `PACKAGE_VARIANT_LIMIT` | const | What variants edit with and their bounds |
| `appendPackageInspector(ctx, options)`, `ensurePackageInspectorService(ctx)`, `createPackageInspectorService(alias?)`, `PACKAGE_INSPECTOR_SERVICE` | host | One inspector per registry id in a LAZY service — `register`, `get(registry?)`, `list()` |
| `PackageRegistryError`, `PackageSourceError`, `PackageInspectorError` | errors | `package-inspector:registry:<registry>:<what>:<subject>:<cause>`; `package-inspector:source:<source>:<what>:<subject>:<cause>` |

## Usage

```typescript
import { createPackageInspector, PackageVerdictKind } from '@owlmeans/package-inspector'
import { createNpmRegistry } from '@owlmeans/package-registry-npm'

const inspector = createPackageInspector({ registry: createNpmRegistry() })

const verdict = await inspector.inspect('loadsh', { intent: 'collection utilities' })
verdict.verdict      // PackageVerdictKind.Suspicious
verdict.lookalikeOf  // 'lodash'
verdict.reasons      // ['lookalike', 'copied-description', 'repository-mismatch', 'deprecated']
verdict.findings[0].detail  // 'imitates lodash: 199506230 weekly downloads against 13852'

const installable = (await inspector.inspectAll(['dayjs', 'loadsh']))
  .filter(entry => entry.verdict === PackageVerdictKind.Genuine)   // only genuine is ever installed
```

In a context (the adapter's `append*` registers into the host):

```typescript
import { ensurePackageInspectorService } from '@owlmeans/package-inspector'
import { appendNpmRegistry, NPM_REGISTRY } from '@owlmeans/package-registry-npm'

appendNpmRegistry(context, { thresholds: { popularDownloads: 500_000 } })
const inspector = ensurePackageInspectorService(context).get(NPM_REGISTRY)
```

## Install policy

```typescript
import { createPackageInspector, PackageVerdictKind } from '@owlmeans/package-inspector'
import { createNpmRegistry } from '@owlmeans/package-registry-npm'
import { createOsvAdvisories } from '@owlmeans/package-advisories-osv'
import { createDepsDevInsights } from '@owlmeans/package-insights-depsdev'

const fetch = pinnedFetch   // one injected fetch for every source (e.g. @owlmeans/file-streams' pinned fetch)
const inspector = createPackageInspector({
  registry: createNpmRegistry({ fetch }), advisories: createOsvAdvisories({ fetch }), insights: createDepsDevInsights({ fetch }),
  policy: 'install', minReleaseAgeDays: 7,
})
const verdict = await inspector.inspect('exceljs', { sources: citedUrls, side: 'server' })
if (verdict.verdict === PackageVerdictKind.Genuine) install(`${verdict.name}@${verdict.chosen!.version}`)  // exact pin
const audit = await inspector.auditLock(lockDiff)   // [{ name, version, verdict: 'blocking' | …, advisories, published? }]
```

The drafting rules 1–4 and 6 run unchanged (the repository manifest is read for a popular package
too); `deprecated` blocks; rule 5 is replaced; then (`inspector/install.ts`):

1. **Release** — `registry.versions`: the newest version that is not a prerelease, not deprecated, not
   above `latest` and published ≥ `minReleaseAgeDays` ago (dates from the registry, else
   `insights.version().publishedAt`, ≤ `maxDateLookups`). None → `no-aged-release`.
2. **Advisories** — every wired source (the advisories port AND the registry's own `advisories`),
   asked once for `{ name }` plus the ≤ `maxReleaseTries` aged releases, merged by id + coordinate.
   `malicious` anywhere → blocking absolute. An advisory of moderate+ (or unknown) severity passes a
   release over for the next older one (a `vulnerable` caution naming it); none clean → blocking
   `vulnerable` listing every id. A low one on the chosen release is a caution.
3. **Young** — < `installYoungDays` since first publish (or no date at all) AND < `lowDownloads` weekly
   → both blocking.
4. **Install hooks** of the chosen release → blocking, unless the name is in `trustedInstallScripts`
   (option, else the registry's list) → caution.
5. **License** outside `licenses` (`packageLicenseHelper`) or none → `license-not-allowed`.
6. **Vouching** — an independent cited source (`sources` minus the package's own homepage, repository
   and registry page) → `cited`; OR ≥ `vouchDownloads` weekly + a verified repository (declared, no
   mismatch, its manifest read — or an attested source relation — and the insights project matching
   it → `repository-verified`) + ≥ `vouchAgeDays` since first publish. Neither → `unvouched`.
7. **Native binaries** — the package, or one an installer brings with it (`relations`, breadth first, ≤
   `maxTreeLookups` packages), ships optional builds per platform bound to one C library
   (`packagePlatformHelper.boundBuild`: `x-linux-x64-gnu`, or a plain Linux build beside a musl one) →
   `platform-binary`, blocking; a caution for `side: 'browser'`. A tree installed on a glibc image does not
   run on a musl one, even when a musl build exists. One build for every Linux binds nothing. A registry
   without `relations`, or one that cannot answer it, finds nothing.
8. **Reputation** — Scorecard (≥ `scorecardCaution` positive, else caution), stars (≥ `starsPositive`
   positive, < `starsCaution` caution), provenance of the chosen release, popular.

No `versions` member, no advisory source, or undated releases without insights → `unknown` with
`unavailable` saying so; any wired source throwing → `unknown`, the detail naming it ("the osv
advisories could not be asked"). Callers treat `unknown` as refused.

`auditLock(entries)` — the advisory sources asked once for the batch; per entry malicious or a high,
critical or unknown advisory → `blocking`, low/moderate → `caution`, a release younger than
`minReleaseAgeDays` → `caution` (dated through insights, else `registry.versions`), an advisory source
that cannot be asked → `unknown`. An entry given with `optional` (its optional dependencies' names in the
lockfile) is judged by rule 7 on them; give them for entries that run on a server.

## The drafting rules (deterministic, in this order)

1. **Unknown** — `manifest` is `null` → `unknown` (`not-found`), never installable; the most
   downloaded neighbour with ≥ `minTargetDownloads` becomes `lookalikeOf` (what the name likely
   misspells). Any registry failure → `unknown` (`unavailable`), with whatever facts were read.
2. **Placeholder** — `holding` (the registry holds a removed package's name) or `unpublished` →
   `suspicious`.
3. **Lookalike** — the top neighbour has ≥ `lookalikeRatio` × the weekly downloads and at least
   `minTargetDownloads` → `suspicious`, `lookalikeOf` = it.
4. **Copied description** — the description (lowercase, single spaces, no trailing punctuation,
   ≥ 12 chars) equals that of one of the top `maxDescriptionChecks` neighbours with ≥ `copiedRatio`
   × the downloads → `suspicious`.
5. **Risky young package** — `young` (< `youngDays`) + `low-downloads` (< `lowDownloads`) +
   `install-scripts` together → all three findings `blocking`; each alone is a caution.
6. **Repository mismatch** — the repository's own manifest names another package → `suspicious`;
   a workspace/private `root` counts only when its name is a near name (`related`, ≤ `nearDistance`).
   A failing repository host is inconclusive, never a finding.
7. **Popular** (≥ `popularDownloads`) — spared rules 3, 4 and 6; its neighbours and repository are not
   even asked. `provenance` and `popular` are positive; `deprecated` and `no-repository` cautions.

`verdict` = `unknown` with `not-found`/`unavailable`, else `suspicious` with any blocking finding, else
`genuine`. `reasons` and `findings` list blocking first, then cautions, then positives.

## Writing a registry adapter

- Map the registry's documents onto `PackageFacts`; keep every wire value (URLs, version markers,
  JSON shapes) in the adapter. `installScripts` holds hook names, never commands.
- `neighbours`: derive candidates with `packageNameHelper.variants(name, { limit })` and keep the ones
  the registry knows, most downloaded first. A registry's search is no substitute — npm search for
  `loadsh` does not return `lodash`.
- `repositoryManifest`: return `root: true` for a manifest that is `private` or declares workspaces.
- Answer 404s with `null`; throw `PackageRegistryError` with `<registry>:<what>:<subject>:<cause>`
  otherwise. Inject `fetch`, time out every request, cap document sizes.
- Register with `appendPackageInspector(ctx, { registry })` from an explicit `append*` — never as an
  import side effect.
- Build every adapter's transport with `createPackageHttp` (your error class in `error`).
- `versions`: dates per version; a document too large for them → `partial: true` with `published`
  absent. `advisories`: one coordinate's advisories carry `affects` of exactly that coordinate; ids
  normalised to GHSA where the source has one; malware marked `malicious`. `tarball`: verify the
  registry's own digest, cap the size, read only from the registry's host.
- An advisory or insights adapter throws `PackageSourceError('<id>:<what>:<subject>:<cause>')`.

## Rules

- Install only `genuine` — under the install policy, exactly `chosen.version`. `suspicious` and
  `unknown` are refusals; quote `findings[].detail` as the reason and offer `lookalikeOf` when present.
- Keep the drafting policy where today's verdicts are relied on (drafting, materials, init): its
  verdicts carry no `chosen`, `install` or `side` fields and never changed.
- Never compare a verdict to a string literal — use `PackageVerdictKind` / `PackageReason`.
- `intent` and `side` are carried, never judged: no rule reads them. `sources` are judged only by the
  install policy.
- `inspect` trims the name; `inspectAll` inspects each trimmed name once and puts each request's
  own `intent` on its verdict.

## Tests

`bun test ./tests` in the package — category A: recorded registry answers judged through an in-test
`PackageRegistry` (`makeRecordedRegistry` over `RECORDS`, the public npm facts of one recorded day
plus invented `acme-*` packages that isolate one rule each; the clock is fixed with `now`). Input
data, not a mock: neighbours are derived the way an adapter derives them, and `failing` makes one
member throw the outage error.

- `inspector.spec` — every rule and its verdict, thresholds moving the lines, `inspectAll` order,
  dedupe and concurrency, an unreachable registry and an inconclusive repository host.
- `install.spec` — the install policy over `makeInstallRegistry` + `makeRecordedAdvisories` +
  `makeRecordedInsights` (`install-context.ts`) and `install-fixtures.ts` (`xlsx`, `exceljs` as npm,
  OSV.dev and deps.dev answered on 2026-11-27; `acme-*` isolating one rule each): drafting unchanged,
  the release pick, malicious, passed-over and low advisories, merged sources, vouching (cited, own
  pages ignored, attested monorepo), young/hooks/license/deprecated, partial dates, every source
  failing closed, `inspectAll` keyed by sources, `auditLock`.
- `helpers.spec` — SPDX expressions, semver order, the shared transport over a real local server.
- `names.spec` — the distance, variants reaching known typosquats' genuine names, normalisation.
- `service.spec` — the host keeps one inspector per registry id.

A new rule gets a recorded `acme-*` package that isolates it and a case in `inspector.spec`; an
adapter's stand-in server and live gate belong to the adapter package.

## Related

- [[package-registry-npm]] (`@owlmeans/package-registry-npm`, OwlMeans connect) — the npm `PackageRegistry`
- [[package-advisories-osv]] (`@owlmeans/package-advisories-osv`, OwlMeans connect) — OSV.dev `PackageAdvisories`
- [[package-insights-depsdev]] (`@owlmeans/package-insights-depsdev`, OwlMeans connect) — deps.dev `PackageInsights`
- [[web-research]] (`@owlmeans/web-research`) — `research:packages` and `research:skill` research only genuine packages
- [[file-inspector]] (`@owlmeans/file-inspector`) — the byte-level counterpart for files
