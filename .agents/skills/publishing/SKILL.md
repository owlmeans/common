---
name: publishing
description: How to cut a release of the OwlMeans Common monorepo — detect which packages really changed against the registry, give only those plus their dependents their next stable version, and stage exactly that set on npm for the operator's 2FA approval. Use when releasing, bumping versions, or publishing any @owlmeans/* package.
---

# Releasing OwlMeans Common

## Where versions go

- **npm takes stable releases only**, each on the operator's explicit instruction and through 2FA:
  the harness stages every version (`npm stage publish`, no 2FA prompt) and the operator approves it
  (library-manager `approve-staged.ts`, or npmjs.com's batch). A prerelease never goes to npm.
- **Prereleases reach development environments through their own registries.** Every dev-chart
  deploy of viable, g0 or static packs the public packages of the common, connect and closed repos
  linked under that checkout's `libraries/` — this repo's included — and publishes them into the release's registry (library-manager
  `dev-registry`). The deploy request covers that publish.
- **Every dev deploy is a release of what changed here** (operator rule). Before it,
  library-manager's environment release (`owlmeans-publishing` → "Environment release") runs the flow
  below with the rc step (`publish.ts --bump rc`), judged against that environment's registry instead
  of npm: the changed packages and their dependents step their prerelease, the consumers are swept,
  and pins, agent-meta and locks follow. A version an environment holds never changes bytes — a lock
  or cache holding the old bytes would keep serving them or fail its integrity check.

## The affected dependency closure is the release unit

Never bump or republish the whole monorepo merely to keep package versions uniform. Start with the
packages whose publishable content changed, then include every transitive dependent whose shipped
dependency range or content consequently changes. A package outside that affected closure keeps
its current version and is not published. A package inside it takes its next stable version
(`0.2.8-rc.3` → `0.2.8`, `0.2.7` → `0.2.8`) when its declared version is already on npm or is still a
prerelease; a new, not-yet-published stable version is published as-is.

The release runs in this order, once:

1. **bump** to the next stable versions — the one place change detection runs: changed packages and
   their transitive dependents (`publish.ts --bump patch`);
2. **update dependencies and pins** — consumer manifests, template trees and their overrides,
   fixtures (`bump-deps.ts --consumers-of common`);
3. **update reference versions** in skills, docs, READMEs and install snippets to each package's
   latest stable — the version this release publishes (`bump-deps.ts --pins-only --fix`); a
   document names no prerelease at any time (`versions`), and change detection ignores the versions
   a markdown file names, so this step republishes nothing;
4. **update the injected skills** — the package-delivered `agent-meta` in **common and internal**
   and the viable-agent template seed (`sync-agent-meta.ts`), then rebuild from clean output;
5. **stage everything that was bumped** (`publish.ts --all --stable`), with fresh operator approval,
   and let the operator approve it with 2FA.

**The viable-agent template, its related skills and its harness follow every bump** (operator
rule): the sweep moves the template's manifests, fixtures and overrides, and `SEED_RUNTIME_DEPS`,
version-quoting tests and the skills that name a version move by hand in the same release —
`^0.1.19` never admits `0.1.20-rc.0`, so a template left behind never receives it. A development rc
step of a package that already carries the next patch's stable version (`0.1.20`) goes to
`0.1.21-rc.0`, at any level of dependency — a manifest range or a code literal on the rc line. A
markdown document never follows an rc step: it keeps naming the latest stable. Details:
library-manager `owlmeans-publishing`.

Steps 2–4 write only into packages that step 1 bumped (their content ships with them) and into
trees nothing publishes. A package outside the closure keeps every range that already admits the
new versions — the harness enforces it — so propagation never expands the closure. Never re-plan
with `--changed` after step 4 and bump what it reports: the doc and skill updates read as new
changes, the second bump moves the docs again, and the release never converges. Install and align
every consumer's lockfile after npm serves the new versions.

**A plan run after the agent-meta sync lists ~100 packages, and that is expected.** The sync
rewrites the embedded skills of every package whose canonical skill drifted — general-scope skills
land in `@owlmeans/agent-skills`, and root packages such as `auth` drag their whole dependent graph —
so `--changed` then sees skill-only drift across the repo. Two ways to release, decided before step 1:

- **Ship only code** — leave the drift: run the steps in order, stage with `--all` (it ships only
  what step 1 bumped; every other declared version is already on npm and is skipped). A package
  carrying only skill drift ships it with its next code change; its npm copy lags until then.
- **Ship the skills too** (the operator asked to reconcile the embedded skills) — run
  `sync-agent-meta.ts` for common, internal and viable-agent `--seed-only` BEFORE step 1, so the one
  change detection sees the drift and bumps it with its dependents; steps 2–4 then run as written (the
  second sync only moves version text). The plan is then ~100 packages; when it is empty afterwards
  (`--dry-run` says `nothing to publish`), the release converged.

**Build from clean until the build passes.** A workspace filter build runs packages concurrently, so a
package can compile before the `build/` of a dependency exists (`TS2307 Cannot find module
'@owlmeans/<dep>'`); each pass finds more of them built. A few packages need two passes, a full clean
of ~100 packages needed three — repeat until the exit code is 0.

## Never publish without being told to

**Publishing is irreversible, public, and affects every downstream consumer. Ask the operator and
get an explicit yes before running the publish step — every time, no exceptions.** A code change
being finished is not permission to release it; neither is a previous release in the same session.
Plan and version-write steps are safe to run unasked, and are the right thing to show the operator
when proposing a release.

Staging is this step too, although nothing is public until the operator approves it. Filling an
environment registry is not: a dev deploy does it, and the deploy request covers it.

The harness enforces this from its side too: a plan is `--dry-run`, an npm run needs `--stable`, and
the local `release.ts` entry point refuses `--publish` without `--confirm`.

## One harness, in library-manager

The release tooling lives in the **library-manager** workspace, cloned alongside this monorepo:
`library-manager/scripts/publish.ts` over `library-manager/scripts/lib/release-engine.ts`. It is
the only definition of "changed", of the bump rule, and of the dist-tag rule, and it serves every
OwlMeans repo.

`.agents/skills/publishing/scripts/release.ts` is a thin shim: it maps this repo's flags onto that
harness, delegates to it, and afterwards reconciles this repo's canonical `**Install:**` lines.
Prefer running the harness directly when you are in the library-manager tree.

```bash
cd ../library-manager

# 1. What would ship, and what would a real run refuse? (safe, read-only)
bun run scripts/publish.ts --project common --dry-run

# 2. Bump once — the closure is decided here and nowhere else (next stable versions).
bun run scripts/publish.ts --project common --bump patch
( cd projects/common && bun install && bun run build )

# 3. Propagate: pins (--no-install: npm does not serve the new versions yet), then reference
#    versions in docs and skills, then the injected skills. Nothing outside the bump moves.
bun run scripts/bump-deps.ts --consumers-of common --no-install --force     # step 1 left the tree dirty on purpose
bun run scripts/bump-deps.ts --pins-only --fix
bun run scripts/sync-agent-meta.ts --project common
bun run scripts/sync-agent-meta.ts --project internal
bun run scripts/sync-agent-meta.ts --project viable-agent --seed-only
( cd projects/common && bun run build )
bun run scripts/publish.ts --project common --all --dry-run                   # checks, never a re-bump
bun run scripts/bump-deps.ts --consumers-of common --check --skip-lock-check   # nothing installed yet

# 4. Commit the bump, the sweep, the docs and the agent-meta sync together.

# 5. Stage everything bumped — ONLY after the operator agreed to it. A refused package aborts the
#    run and every later batch: re-run the same command (served and staged versions skip). Then
#    the operator approves with 2FA, in record order — or on npmjs.com (Packages → Staged packages).
bun run scripts/publish.ts --project common --all --stable
bun run scripts/approve-staged.ts --record tmp/npm-staged/common-<ts>.json --wait   # the operator

# 6. Once npm serves the new versions, install every consumer, align the ranges each bun.lock
#    records, and verify.
for r in common internal viable-agent viable native static; do ( cd projects/"$r" && bun install ); done
bun run scripts/align-lock.ts --project common,internal,viable-agent,viable,native,static
bun run scripts/bump-deps.ts --consumers-of common --check
```

Two template trees are seeded from **this** repo's canonical `.agents/skills/`, and each is
refreshed only by a run naming its own repo: `create-app`'s tree (`--project common`) and
viable-agent's `packages/template/.agents/skills/` (`--project viable-agent`). A change to a common
skill therefore needs both runs, or the second seed keeps shipping the previous wording into every
generated application.

Each step writes into a separate git repo — commit the bump plus the agent-meta sync together in
this repo, viable-agent's refreshed seed in viable-agent, and the swept manifests plus lockfiles in
each consumer that tracks its `bun.lock` (`viable`, `native`).

**An install never realigns a lockfile's recorded ranges.** `bun install` keeps the dependency
ranges `bun.lock` records for a workspace — and, for a workspace linked by path, not reliably even
its recorded `version` — so every range the sweep moved stays at its old value there and the next
install churns the file. Step 6's `align-lock.ts` rewrites each recorded range to its manifest's
value where the resolution already recorded satisfies the new range, and each recorded workspace
version or name where the lock resolves that package by path to that workspace (a path resolution
consults no version) — never touching a resolution — and then validates every repo with
`bun install --frozen-lockfile --dry-run`. That validation cannot see a stale range, so
the proof is `bump-deps --check`, which compares every consumer lockfile with its manifests last
(exit 13). A row the tool marks `bun install` is a resolution change: install that repo, then align
again. The pre-publish check in step 3 passes `--skip-lock-check`, since consumers are swept
`--no-install` there and no lockfile can agree yet.

| Option | Effect |
|---|---|
| `--changed` | Ship what differs from the registry plus its dependents (**default**) |
| `--all` | Skip the content comparison and publish every candidate whose declared version is not yet on npm; a candidate whose version is already there is skipped — or, under `--bump`, stepped |
| `--bump patch` | Give every affected package whose declared version is already on npm, or still a prerelease, its next stable version; realign ranges across the whole repo, then stop |
| `--bump rc` | The development step instead: the prerelease counter (a stable version opens the next patch's `-rc.0`) |
| `--stable` | The operator's explicit instruction for this npm release (exit 17 without it) |
| `--mode staged\|direct` | `staged` (default): `npm stage publish`, approved later with 2FA; `direct`: `npm publish` on the operator's terminal |
| `--tag <dist-tag>` | Force one tag; `auto` (default) is `latest` |
| `--filter <glob>` | Narrow the candidate set — and with it what can ship. Read the warning under "Ordering, cycles and ranges" before using it on a write run |
| `--concurrency <n>` | Parallel registry operations (default 8) |
| `--dry-run` | Print the plan; write nothing, publish nothing |
| `--otp <code>` | npm one-time password for `--mode direct` without a terminal |
| `--allow-npm-prerelease` | Let a prerelease reach npm under an explicit non-`latest` `--tag` — only on the operator's explicit word (exit 19 without it) |
| `--include-private` | Also publish packages marked `"private": true` (normally skipped) |
| `--force` | Bypass the dirty-repo guard — never the agent-meta or range pre-flights |
| `--skip-agent-meta-check` / `--skip-pin-check` | Escapes for the two pre-flights; see the exit codes below |

The equivalent through the shim, from this repo: no flags = plan, `--apply` = `--bump patch` (or
the `--bump` given), `--publish --confirm` = the npm run; `--tag`, `--mode`, `--all`, `--filter`,
`--concurrency`, `--otp`, `--stable`, `--allow-npm-prerelease` and `--force` pass straight through. The shim rejects `--baseline`, `--set`, `--only` and `--json` with
exit 1: the engine compares each package against the version it declares and derives the next one,
so there is nothing left for them to select.

Whole-repo comparison of ~100 packages takes about 20 seconds, so run the plan rather than
reasoning about what you think changed.

## Release only what changed

A package whose shipped content is identical to what is already on the registry **keeps its version
and is not republished**. What ships is the changed packages plus everything that depends on them,
transitively — dependents must ship because their `@owlmeans/*` ranges have to move with the bump.

Versions across the monorepo are therefore **deliberately not uniform**: after a release, untouched
packages sit at older versions than released ones. That is the intended state, not drift to repair.
Do not "resynchronise" versions — a blanket bump republishes ~90 packages to ship one fix, and every
downstream lockfile churns for nothing.

## A registry-only file is usually a stale build leftover

`tsc -b` never deletes an output whose source was removed, so a publish from a `build/` that was not
cleaned ships compiled files of sources deleted long before ([[versioning]] memory names the known
cases). A diff of a local pack against
the published tarball that shows files ONLY in the registry copy, with no `src/` counterpart in that
tarball and nothing importing them, is dead weight — **not** newer content and **not** a sign the tree
lags (`git log --diff-filter=D -- packages/<pkg>/src` finds the deletion). Do not skip a package for
it; clean `build/` and `tsconfig.tsbuildinfo` and rebuild before the plan so the leftovers stop
shipping.

A plan that lists most of the repo is expected when a few root packages (`basic-ids`, `context`,
`config`, `flow`, `i18n`) really changed — every dependent follows. Propagation itself never widens
it: the harness rewrites no admitted pin outside the release and hashes no `build/`, so a plan that
widens after steps 2–3 means a real content edit landed (after step 4, see the agent-meta rule above). A `0.0.x` package needs every consumer pin moved (a caret on `0.0.n` is exact).

## How "changed" is decided

Against **the registry**, not git: the question a release answers is "does what I would publish
differ from what is published", and that stays answerable with a dirty tree, no tags and no release
branch — none of which this repo has (it carries zero tags). For each package the harness hashes
the exact file set `npm publish` would upload (`npm pack --dry-run`, with lifecycle scripts ignored
so planning never mutates the tree) and compares it to the same hash computed from the published
tarball.

Two fields are excluded from that hash, and the tool is useless without the exclusion: a package's
own `version` and its `@owlmeans/*` ranges. Both move mechanically on every bump, so counting them
would report the entire graph as changed forever and collapse this back into a blanket release.
`build/` is excluded as well whenever the package ships its `src/` (every package here does): build
output is not reproducible byte for byte — an incremental build drops `//# sourceMappingURL`
comments a clean one writes, and `tsc` orders union members in a `.d.ts` by check order — so
hashing it reported untouched packages as changed and dragged in their dependents. A source edit
still shows in `src/`.

Consequences worth knowing:
- A package **never published**, or one whose declared version is not on the registry, counts as
  changed — a version prepared but not yet released goes out on the next run.
- A package whose local hash cannot be computed is treated as changed. Shipping something
  unnecessary is recoverable; silently skipping a real change is not.
- `build/` still ships, so **build before publishing** — a stale `build/` ships stale code even
  though the plan (which compares sources) calls the package right.

## npm page metadata

Every `packages/*/package.json` carries the fields npm shows in its sidebar, right after
`license` (or `description` when that comes later):

```json
"homepage": "https://owlmeans.com/docs/",
"repository": { "type": "git", "url": "git+https://github.com/owlmeans/common.git", "directory": "packages/<dir>" },
"bugs": { "url": "https://github.com/owlmeans/common/issues" },
"author": "Igor Tkachenko <igor.tkachenko@owlmeans.com> (https://owlmeans.com)"
```

A new package copies them with its own `directory`. closed uses the same values without `directory`.

## Versions and dist-tags

An affected package whose declared version is **already on npm** cannot ship as it stands. A real
run stops with **exit 10** and lists them. `--bump patch` is the answer: it gives each such package —
and each affected package still on a prerelease — its next stable version (`0.1.18-rc.7` →
`0.1.18`, `0.1.18` → `0.1.19`), realigns every dependent range onto the new versions keeping the
operator the author chose, writes the manifests, and stops — so the tree gets reinstalled, rebuilt
and committed before anything is published. A `--dry-run` shows those rows at the version the bump
would give them, lists every refusal a real run would stop with, and exits 0.

npm takes stable versions only: a real run stops with **exit 17** without `--stable` and with **exit
19** for a prerelease. The dist-tag defaults to `auto`, which is `latest`; pass an explicit `--tag`
only to override every row at once (a `release-<v>` tag the operator moves later).

Development steps the rc: `0.1.18-rc.7` → `0.1.18-rc.8` (`set-versions.ts --bump rc`), an alpha or
beta line keeping its counter, a stable version opening the next patch's `-rc.0`. Environments
receive it from their registries at the next deploy, whose environment release steps whatever was
not stepped yet.

## Ordering, cycles and ranges

Publish order is the Tarjan condensation of `dependencies` + `peerDependencies`, emitted
dependencies-first: every batch ships before the batches that depend on it. Only the order of
members **within** one strongly connected component is unspecified, which is fine because npm does
not check dependency availability at publish time. `workspace:` / `file:` / `link:` ranges — notably
`@owlmeans/dep-config` — carry no version and are never touched.

**Do not `--filter` a run that writes.** Range realignment and the ship set are decided over
different sets: `--bump` rewrites every owned package whose range names a bumped package, while
the ship set is trimmed to packages the filter admits. So a filtered write run rewrites the ranges
of packages the filter kept out of the ship set, and those packages never reach npm carrying the
rewrite — and because a package's own version and its `@owlmeans/*` ranges are excluded from the
change hash, a later `--changed` run reports them unchanged, so the drift never repairs itself.
Use `--filter` for a `--dry-run`; release the repo whole.

## Install lines are generated bookkeeping

Every package-specific skill here opens with an `**Install:**` line naming its package and a caret
range. The shim rewrites those lines to each named package's current version after any successful
write run — `--apply` and `--publish` alike — and across ALL skills, not only the bumped set.
**Never hand-maintain a version there**, and never "fix" one in a docs-only change: the next run is
what fixes it. Afterwards re-run the agent-meta sync so the embedded copies follow the canonical
text.

## A small release must not touch create-app or agent-skills

Every package README carries `npx @owlmeans/agent-skills@^<version>`, and `create-app`'s template
pins most of the repo, so a release that moved either would change every package's shipped content.
The harness keeps them out (library-manager `scripts/lib/release-scope.ts`): the sweep, the doc-pin
fixer and the `--bump` realignment leave any range inside a package that is not being bumped —
its README, its embedded skills, `create-app/template/**` — when it already admits the new version
(a same-triple caret admits every later rc). They rewrite it only when it no longer admits it, and
that package then ships for a real reason. So `agent-skills` and `create-app` enter a release only
when their own content changed, and their bump no longer rewrites any other package.

Keep it that way when authoring: a shipped skill pins only its OWN package. An example of pinning
another package writes `"@owlmeans/x": "^<version>"` — the sync leaves a placeholder as written,
while a live version would be re-synced on every release of `x` and republish the skill's owner.

A fix found after a publish is its own release: the fixed package and its dependents only. Do not
fold unrelated edits into it — a canonical skill of a widely depended package widens it for nothing.

## Pre-flights and exit codes

`publish.ts` applies its gates before anything reaches npm, each naming what clears it:

| Exit | Gate | Runs on | What clears it |
|---|---|---|---|
| 3 | dirty repo | any run that writes (skipped under `--dry-run`) | commit, or `--force` |
| 8 | a canonical skill cites a monorepo path | a publish run — not `--dry-run`, not `--bump`, not `--skip-agent-meta-check` | reword that skill (below); regenerating will not clear it |
| 7 | agent-meta drift — an embedded copy or a template seed is stale or missing | the same runs as 8, judged after it | `sync-agent-meta.ts --project common` |
| 12 | an `@owlmeans/*` range resolves nothing, or nothing satisfiable; or a nested `@owlmeans/*` copy sits in a package's own `node_modules` | *every* invocation, `--dry-run` and `--bump` included, unless `--skip-pin-check` | fix the range (`bump-deps.ts --pins-only --fix` rewrites the documented ones); delete a nested copy and reinstall |
| 10 | an affected package's version is already published | a `--changed` (default) publish run; under `--all` a taken version is dropped from the ship set instead, so nothing blocks (a `--dry-run` previews the bumped version and exits 0) | re-run with `--bump patch` |
| 17 | a version would reach npm without `--stable` | a publish run (a `--dry-run` warns) | `--stable`, on the operator's explicit instruction |
| 19 | a prerelease would reach npm | a publish run (a `--dry-run` warns) | `--bump patch` first; environments get prereleases from their registries |
| 20 | `--mode staged` with npm < 11.15.0 | a publish run | upgrade npm, set `NPM_BIN`, or `--mode direct` |
| 21 | `--mode direct` without a terminal or `--otp` | a publish run | stage instead, or run it on the operator's terminal |

The other non-zero exits are outcomes, not gates: **2** a CLI parse error, **5** a failed
`npm stage publish` / `npm publish` — the run stops there, since later packages may depend on it —
and **6** nothing publishable left after the filter.

Three codes belong to the sibling tools and never come out of a publish run. **9** is
`sync-agent-meta.ts` refusing a canonical skill that routes to no package: classify it in the
harness's `agent-meta-routing.ts` — `DEV_ONLY` for monorepo governance (`REPO_DEV_ONLY[<repo>]`
when another repo distributes a skill of the same name), or `MULTI_PACKAGE_LEADS` naming the
package that carries it. **11** is `bump-deps.ts --check` finding a pin that does not match its
source version: re-run the sweep without `--check`. **13** is `bump-deps.ts --check` (or
`align-lock.ts --check`) finding a `bun.lock` that records a range its manifest no longer declares:
run `align-lock.ts` over the repos it names, installing first any repo whose rows say
`bun install`. `publish.ts` reads only the drift and violation halves of the agent-meta check, so
an unroutable skill is caught by the sync, never by a release.

7 and 8 are independent: strictness decides the verdict, never the generated bytes, so `--check`
and a plain sync always agree on what is stale.

The **range pre-flight (12)** runs on *every* invocation — `--dry-run` and `--bump` included.
It fails on six verdicts: a range that resolves through a dist-tag or an unbounded branch
(`latest`, `next`, `*`, `""`), a `workspace:`/`file:`/`link:` range inside a template tree, a range
this harness cannot parse, a range no published or local version satisfies, a registry query
that failed, and an `@owlmeans/*` entry inside a workspace package's own `node_modules` — a second
module identity (see the `bun` skill). A tag-resolved range is the sharpest of them: publishing over one ships a release the
consumer never receives, in a tree that builds and tests green against the previous API. A package
with nothing published yet only **warns** — it never trips the gate, so a first release needs no
flag. `--skip-pin-check` is a deliberate exception, and the case the gate itself names is an
unreachable registry, where nothing can be concluded and a release still has to go out. Never reach
for it to walk past a tag-resolved or unsatisfiable range: that is the failure it exists to
prevent.

## Exit 8 — a skill cites a monorepo path

Each package ships its guidance under `agent-meta/`, read by consumers who installed from npm and
have no monorepo, so a `packages/`-rooted reference points at a tree they do not have. The agent-meta
sync and the publish pre-flight both refuse on it **by default**, listing
`<package>: monorepo paths in <canonical file>: <matches>`.

Fix and re-run the same command — a normal step, not a blocker:

1. Open the **canonical** file named (root `.agents/skills/…`), never a generated `agent-meta/` copy.
2. Name the package and symbol instead of the path — ``see `makeContext` in `@owlmeans/web-client` ``
   rather than a `packages/`-rooted path to that module. Paths inside the consumer's own project
   (`src/…`) are fine.
3. Re-run; each run lists at most 5 matches per file, so repeat until clean.

Fenced code blocks are scanned too. Do not bypass with `--no-strict` / `--skip-agent-meta-check`:
that ships a pointer to a directory the reader does not have.

## After a release

Downstream repos do **not** pick this up on their own. A consumer with a lockfile pinning older
versions keeps them until its ranges are refreshed and it reinstalls — see the `bun` skill's
troubleshooting section for the shadow-copy failure that a half-updated tree produces.

`bump-deps.ts --consumers-of common` sweeps the right set in one command: `internal`,
`viable-agent` and `viable`, plus the two template trees that belong to no workspace (the
viable-agent template and this repo's `create-app` template). `--check` on the same command exits
11 listing any pin that still disagrees, and is the proof the sweep is complete. The sweep rewrites
`overrides`/`resolutions` entries too, not only the four dependency blocks — refreshed to the
current version while keeping each entry's OWN operator (exact stays exact, `^`/`~` stay as
written), since an override forces one resolved version onto the whole tree and its author already
chose that operator on purpose. An unswept exact template override goes unsatisfiable the moment a
sibling range moves past it — invisible here, failing only inside a freshly staged target.

### An approved version is not "installable yet"

An approval (or a direct publish) means npm accepted the version, not that the registry serves it.
For minutes afterwards `npm view <pkg> dist-tags` can still report the previous version, and an
install that asks for the new one fails with `No version matching "<range>" ... (but package exists)`.

This bites anything that installs from public npm right after a release — most sharply the
viable-agent template gate, which installs into throwaway copies. Because the release realigns
**dependent ranges**, a single package the registry has not caught up on blocks the entire
install, and the packages that are visible resolve fine, so the failure names a package you may
not have touched.

So before running anything that installs the release, wait for every version in the batch — not
just the one you changed (`approve-staged.ts --wait` does it per version; after a web-batch approval
poll by hand):

```sh
for p in client:0.1.19 client-socket:0.1.19 …; do
  n=${p%%:*}; v=${p##*:}
  [ "$(npm view @owlmeans/$n@$v version --prefer-online 2>/dev/null)" != "$v" ] && echo "lagging: $n"
done
```

Only once that is silent, drop bun's cached manifests
(`cd ~/.bun/install/cache && grep -la '@owlmeans/' *.npm | xargs -r rm -f`) and install. Purging
**before** the registry has caught up is counterproductive: bun refetches and re-caches the stale
manifest.

## Related

- [[versions]] — version format, caret ranges, the `dep-config` exception
- [[bun]] — install/link behaviour and mixed-version troubleshooting
- [[dependency-tree]] / `tree.md` — the package graph this harness walks
