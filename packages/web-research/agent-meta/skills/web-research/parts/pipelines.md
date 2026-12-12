---
name: pipelines
description: The five research pipelines — inputs, steps, what each step records, outputs and gaps; resume and crash behaviour; the composed packages run inside research:skill; the design reference format.
metadata:
  purposes: agent, job, data
  mentions: makeResearchPipelines, ResearchPipelines, ResearchWiring, research:implementation, research:project, research:design, research:packages, research:skill, ImplementationInput, ImplementationOutput, ProjectInput, ProjectOutput, DesignInput, DesignOutput, PackagesInput, PackagesOutput, SkillInput, SkillOutput, ResearchGapCode, RESEARCH_LIMITS, asStep, makeDesignAnalyzer
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/web-research — Pipelines

Seed every pipeline with `{ input }` and read `result.state.output` (bounded: sources ≤ `maxResults`
or pages, gaps ≤ `maxGaps`). Output paths are the CALLER's (`input.outputs`), written through
`store.outputs`; the run's own files live under `runs/<runId segments>/` of `store.sources` until
`cleanup`.

| Pipeline | Input | Steps | Output |
|---|---|---|---|
| `research:implementation` | `topic`, `questions?`, `instruction?`, `context?`, `maxQueries?` (≤ 3), `maxResults?` (≤ 5), `blockedDomains?`, `outputs.doc` | `plan` → `search` → `collect` → `screen` → `synthesize` → `cleanup` | `{ doc?, sources, gaps }` |
| `research:project` | `url`, `instruction?`, `maxPages?` (≤ 8), `depth?` (≤ 2), `outputs.doc` | `crawl` → `screen` → `summarize` → `cleanup` | `{ doc?, sources, pages, gaps }` |
| `research:design` | `url?` or `bundleRoot?` (+ `entry?`), `instruction?`, `outputs.{doc, designMd?, tokens?}` | `collect` → `analyze` → `pack` → `cleanup` | `{ doc?, url?, by?, rendered?, marks?, gaps }` |
| `research:packages` | `packages: { name, intent? }[]` (≤ 5), `context?`, `need?`, `maxPages?` (≤ 6), `outputs.{doc, notesDir?}` | `inspect` → `read` → `screen` → `notes` → `cleanup` | `{ doc?, verdicts, notes: { name, doc? }[], gaps }` |
| `research:skill` | `name`, `skillName` (`^[a-z0-9-]{1,64}$`), `intent?`, `need?`, `notes?` (an outputs path), `context?`, `audience?`, `outputs.{doc, notes?}` | `notes` → `write` → `validate` → `cleanup` | `{ doc?, notes?, verdict?, chars?, repaired?, gaps }` |

## research:implementation

- `plan` — one Analyst structured call (`{ queries }`), deduplicated, cut to `maxQueries`; the topic
  itself when the model names none. No `search` wired: no call, the record says `unavailable`.
- `search` — one `search(query, { maxUses: 1, contextSize: 'low', blockedDomains?, spectator? })` per
  query, each answer a unit record. Candidates: each query's best URL first, then each query's
  second (round robin), fragments and tracking parameters dropped, blocked domains left out,
  `maxResults + collectSpare` kept. A failing search is a `search-failed` gap, never a failure. A
  search answering `LlmSearchUnsupportedError` is recorded `unavailable` (the unit and the step record);
  the later queries are recorded unavailable without being asked. A search answering
  `LlmSearchTimeoutError` is recorded `timeout` (the unit, its `error` the message; the step record's
  `timeout: { query, detail }`); the later queries are recorded `timeout` + `skipped` without being asked.
- `collect` — `reader.collect` candidates in order until `maxResults` are cloned
  (`limits.implementationCollect`: the page only, no assets); a page bundle's text becomes
  `content.md` (llm-reader's page content); a text file is read as is; a binary is `unreadable`.
- `screen` — see the `screening` part. `synthesize` — the usable sources fitted into `promptTokens`,
  one Analyst text call (Summary, Business recommendations, Technical recommendations, Risks and
  pitfalls, Open questions — every claim `[n]`), the package's `# Research: <topic>` title and Sources
  list around it. Nothing usable ⇒ no report and a `no-sources` gap (`search-unavailable` alone when
  there was no search, or the search answered that it cannot search; `search-timeout` alone when the
  first search timed out for good). `search-unavailable` and `search-timeout` lead the gaps when present.

## research:project

`reader.crawl(url, { intent: PROJECT_CRAWL_INTENT, maxPages, depth, delay: limits.crawlDelayMs })` —
robots.txt honoured, same origin, the reader's link ranking. Each page's html (screened) and Markdown
(read) are saved. `summarize` is one Analyst call: Purpose, Audiences and roles, Features, Key flows,
Data entities, Pricing model, Integrations, Differentiators, every statement `[n]`. A repository page
(GitHub) is a site like any other.

## research:design

- `collect` — `url` ⇒ `reader.collect` into the run's `bundle/` (`limits.designCollect`: stylesheets,
  fonts, pictures, `bundle.json`); `bundleRoot` ⇒ recorded and read in place.
- `analyze` — `makeDesignAnalyzer({ models: models.reader(), renderer })`: a reader whose plugins are
  the local bundle and an offline refusal, so no request reaches the network; rendered when a
  renderer is wired (parsed on failure, `not-rendered`); llm-reader's design analyst writes DESIGN.md +
  tokens, the measured facts alone without models or on failure (`design-by-facts`). Outline = the
  facts' blocks + headings ≤ h3; marks = site name, logo alts, the header brand, the title's lead
  segment, logos and icons the bundle holds (mapped back to their original URLs). Written to the
  area (and `outputs.designMd` / `outputs.tokens` when asked).
- `pack` — rendered without a model: Palette, Typography (+ loaded fonts), Spacing and shapes,
  Components, Layout and blocks, Look and feel (DESIGN.md's Overview, Layout, Do's and Don'ts), then
  `## Brand marks — do not reuse`. Brand names are replaced by "the reference brand" everywhere above
  that section.

## research:packages

- `inspect` — `inspector.inspectAll` (full verdicts kept in the area, summaries in the output — with
  `chosen`, the release an install-policy inspector chose; the notes then describe that version).
- `read` — per genuine package (unit record): the registry readme (`readmeChars`) as a source cited by
  the registry page, and `reader.crawl(homepage ?? repository page, { intent: DOCS_CRAWL_INTENT,
  maxPages ≤ maxDocsPages, depth: docsDepth })`. No start page or nothing read ⇒ `docs-unavailable`.
  Then, with `wiring.repositoryDocs`, the repository's documentation index pages it names (raw
  `docs/README.md`, `docs/index.md`, `examples/README.md`, the package directory first) cloned through
  the reader (role `repo-docs`, ≤ `maxRepoDocs` read; a missing candidate is no gap). Then, when the
  readme and documentation read hold fewer than `thinDocsChars` characters — or, with a `need`, when no
  fenced code block of them names all but one of the need's first four key words (the internal
  `needUtils`: stop words out, singular, known forms — `http` also `request`/`response`/`fetch`/`streamable`,
  `serve` also `server`/`handler`) — `wiring.code.files({ name, version, need? })` (version = `chosen` else
  latest): `package.json` first, then the files with `matches` (the need's declarations, role
  `code-need`, titled `… — declarations for the need: <exports>`), then `.d.ts`, then the rest, ≤
  `maxCodeFiles`, each capped at `codeFileChars`, ≤ `codeChars` in all, the others of role `code`
  (`package:<name>@<version>/<path>`, fenced). Thin ⇒ `docs-thin`, uncovered ⇒ `need-uncovered`
  (`detail` the files read); the reader throwing ⇒ `code-unavailable`. Every repository page and code
  file goes through `screen` like any source.
- `notes` — per genuine package one Writer call (Install, Imports — FIRST the root's canonical import,
  ESM and CJS, default vs named, then subpaths; Core API with signatures, Usage, Configuration, Pitfalls
  and breaking changes for the current major), cited per package. The facts it reads carry the
  manifest's entry points (`facts.entry`: module system, `main`, `module`, `types`, the exports root and
  subpaths) and the readme's own import lines of the package, root imports first (the internal
`packageEntryUtils`);
  a CommonJS main with no named root import in the sources is a DEFAULT import. The package renders the
  same as `## Entry points (package manifest)` right under each notes title (ending
  `The package root is importable: \`<name>\`` when it is). With a need and `code-need` sources the writer
  also gets `NEED_CODE_INSTRUCTION`, and the package renders those sources verbatim (≤ `needCodeChars`,
  every fence closed) as `## Declarations for the need (the package's own code)` after the model's prose,
  before Sources. Notes of a need written WITHOUT code that say their sources lack the API (signatures or
  declarations missing, the docs not showing how) get ONE second look, guarded by the notes record's
  `checked`: the code is read for the need, the screen runs over the new sources, and the notes are
  written again (`restudied` files; `need-uncovered` … after the notes lacked the need's API; a reader
  throwing ⇒ `code-unavailable`). The doc: a verdict table (suspicious ones with "did you mean …?"), then
  each package's notes one heading level down; `notesDir` also gets `<name>.md` per package.

## research:skill

- `notes` — skipped when `input.notes` is given; otherwise `research:packages` for the package, composed
  with `asStep` (child run `<runId>/notes`, notes at `outputs.notes ?? <doc>.notes.md`). Its gaps and
  verdict go to the step record.
- `write` — one Writer call from the notes (`notesChars`), normalized (`skillValidator.normalize`) and
  kept as a draft in the area. No notes (not genuine) ⇒ no draft, no skill. `need` is passed to the
  composed packages run and read as `Needed for: …` with `SKILL_NEED_INSTRUCTION` (the first recipe does
  exactly that) — and `SKILL_NEED_CODE_INSTRUCTION` when the notes hold the need's declarations (the first
  recipe calls exactly those exports with the options they declare; Core API gives their signatures as
  declared; never another way the notes show for something else). Notes written from code alone are
  notes: a thin package still gets its skill.
- `validate` — `skillValidator.validate(text, skillName, { package, rootImport })`: `rootImport` when
  the notes import the root or say it is importable — the `## Imports` section must then show the root's
  import; and no code example may take the package (its root binding, else its camel-cased name) as a
  function parameter. The writer is told both (Imports opens with the root's ESM and CJS forms; recipes
  import the package at their top). On faults ONE repair call with the fault list, then a
  `ResearchSkillError` (`errors`) that fails the run. Only a valid file reaches `outputs.doc`.

## Resume

Build the pipelines again over the same `runs` and `store` (new models are fine) and call
`resume(runId, { deps })`, or `invoke` the same `runId` (an unfinished row continues). Without a run
store a re-invoke starts at the first step, and every step still skips on its durable record.

## Adding a step or a pipeline

- **A step** — an id in the pipeline's step enum (`ImplementationStep`, …), an entry in its spec
  (`after:` its predecessor), a `<step>At` marker and counters on the state type. Its `skipWhen` is
  the marker OR the step's durable record (`area.step(<step>) != null`); its `run` does the side
  effects, then saves the record (`area.saveStep`), then returns the marker and counters — never page
  text or an unbounded list.
- **A loop** writes one unit record per unit (a search, a page, a package) and skips the units
  already recorded, so a resume repeats nothing.
- **Web sources** are cloned through the run's cloner and screened by its screener (the internal
  `SourceCloner` and `SourceScreener` of `ResearchKit`) before any model reads them; synthesis reads
  only the usable source records, fitted into `promptTokens`.
- **Cleanup** marks the bounded `output` before it removes the run's area.
- **A new pipeline** — its alias in `ResearchPipeline`, a step enum, a `PipelineSpec` and its
  instructions exported from the index, input/output/state types, a `make…Pipeline(kit)` over the
  internal `ResearchKit` (wiring, limits, sources helper, area, cloner, screener) added to
  `makeResearchPipelines` and `ResearchPipelines`, its limits in `ResearchLimits` /
  `RESEARCH_LIMITS`, and a spec of its own (resume included) — see the `testing` part.
