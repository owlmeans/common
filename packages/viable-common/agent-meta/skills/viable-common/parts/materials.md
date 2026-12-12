---
name: materials
description: "The materials contract — files a person attaches to a NEW project's prompt and the references they point at instead (links, online research, npm packages), and the batches a work card, a free-flight request or a steering message carry after initialization: purposes, statuses, removal reasons and uses, the platform's catalogue record and its schema, the target's docs/materials/index.md document (render, parse, relevance, generated documents), the workload directories and keep list, the batch kinds, states, limits, names and the cards.json map, the upload limits and the brief budget."
metadata:
  purposes: data, agent, config
  mentions: MaterialPurpose, MaterialStatus, MaterialRemoval, MaterialUseBy, MaterialUseTarget, ProjectMaterialRecord, ProjectMaterialRecordSchema, MaterialIndexEntry, MaterialIndexEntrySchema, materialIndexHelper, MATERIALS_DIR, MATERIALS_INDEX, MATERIALS_ASSETS_DIR, MATERIALS_ASSET_PURPOSES, MATERIALS_KEEP, MATERIALS_LIMITS, MATERIALS_UPLOAD_POLICY, MATERIAL_TEXT_KINDS, MATERIALS_BRIEF_TOKENS, MATERIALS_SCOPE_PURPOSE, materialPathHelper, MaterialsBatchKind, MaterialsBatchState, MaterialsBatchRecord, MaterialsBatchView, MaterialsBatchSummary, MATERIALS_BATCH_LIMITS, MATERIALS_BATCH_LINK_LIMITS, MATERIALS_BATCH_POLICIES, MATERIALS_BATCH_PREFIXES, MATERIALS_CARDS_MAP, materialsBatchHelper
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-common — Materials

"Materials" in code, "Files" in the UI: what a person attaches to a NEW project's prompt
(`src/materials/`, in the barrel). Four runtimes read the same names — the browser that checks the
limits, the API that enforces them and stores the rows, the agent that analyses and places the
files, the publisher that serves the placed assets. **References** are what a person points at
instead of uploading — links, online research requests, npm packages — in the prompt or in the
specification while confirming it; what is fetched for them becomes rows like uploaded files
(the `material-references` part).

## Vocabulary

| Name | Values / meaning |
|---|---|
| `MaterialPurpose` | `specification`, `brand-logo`, `icon`, `font`, `css-example`, `layout-sketch`, `html-prototype`, `algorithm-example`, `graphic-asset`, `video-asset`, `audio-asset`, `model-3d`, `notes`, `other` |
| `MaterialStatus` | `received` (stored, not analysed), `catalogued`, `removed` (dropped by the agent), `rejected` (refused by the API, no bytes kept), `placed` (in the workload) |
| `MaterialRemoval` | `type-mismatch`, `dangerous`, `executable`, `prompt-injection`, `limit`, `archive-invalid`, `path-invalid`; for a batch's rows also `used` (a disposable file deleted once its run completed or finished) and `moderation` (refused by the content gate at the run's start) |
| `MaterialUse` | `{ target, by: MaterialUseBy (name / reference / analysis), source?, note? }` — `source` is `'prompt'` or the citing material's path |
| `MaterialUseTarget` | the KNOWN targets (`logo`, `favicon`, `hero-image`, `hero-video`, `background-audio`, `section-media`, `font`, `theme`, `home-structure`, `architecture`, `specification`, `example`); `MaterialUse.target` stays a string |
| `MATERIAL_USABLE_STATUSES` | `received`, `catalogued`, `placed` — what a reader may use |

## The record and the entry

`ProjectMaterialRecord` is the platform's `project-material` row: platform ids as plain strings
(`id?`, `projectId`, `entityId`, `slotId`), `scope` (the claimed storage path
`<entitySlug>/<slotId>/new-project` — claimed once, stored, read back, never recomputed;
`MATERIALS_SCOPE_PURPOSE` is its last segment), `path` (original relative path, folders kept),
`name`, `size`, `mime?`, `kind?` (a `@owlmeans/file-inspector` `FileKind` value, typed as a string),
`digest?`, `from?` (the archive), `status`, `reason?`, `purpose?`, `description?`, `details?`
(`MaterialDetails`: width, height, pages, language, duration, palette — open), `uses?`,
`transcript?` (its markdown analogue under `docs/materials/`), `placedAt?`, `batch?` (`MaterialsBatchRef { kind, id }` —
the batch the row belongs to; absent = the project's own new-project file), `createdAt: Date`,
`updatedAt?: Date` — dates as `Date`, like every platform record.

`MaterialIndexEntry` is the record without `MATERIAL_PLATFORM_KEYS` (ids, `scope`, `batch`, timestamps):
what the target document carries.

A fetched file's row carries its provenance at `details.link` (`MaterialLinkDetails`: `url` — the
file's own, `linkId` — its ledger link, `intent`, `own`, `primaryDesign?`, `completes?` — the html
path an asset was fetched to complete, whose ownership it inherits). `details` stays open; writers
check the shape with `MaterialLinkDetailsSchema`, readers use `materialLinkOf(entry)` — tolerant: a
link without `url`, `linkId`, a known `intent` or a boolean `own` reads as none, so a hand-edited
index cannot make an upload look fetched. A file that is not the person's own is never a brand mark
or a hero and is placed with the originals, never among the public assets.

Schemas (`ProjectMaterialRecordSchema`, `MaterialIndexEntrySchema`, `MaterialUseSchema`) are
record-element schemas re-applied as a Mongo `$jsonSchema`: no `integer`, `DateSchema` for dates,
`IdValueSchema` for ids, nullable enums listing `null`, `details` an open object
(`additionalProperties: true`, no typed map), and `kind` / `use.target` as plain strings — a newer
agent may name a kind or a use an older platform does not know, and a row the platform cannot store
is a file the person loses.

## The target document

`MATERIALS_DIR = 'docs/materials'`, `MATERIALS_INDEX = 'docs/materials/index.md'`,
`MATERIALS_ASSETS_DIR = 'sources/web/public/assets'`; `MATERIALS_KEEP` is both directories and is
spread into every wipe's keep list (the library's `initializeProject`, the platform's reinit) —
a placed material exists nowhere else once its storage scope is purged.

`MATERIALS_ASSET_PURPOSES` (`ReadonlySet<MaterialPurpose>`: `brand-logo`, `icon`, `font`,
`graphic-asset`, `video-asset`, `audio-asset`, `model-3d`) are the WEB ASSETS — placed under
`MATERIALS_ASSETS_DIR` and served at `/assets/<original path>`; every other purpose is placed under
`MATERIALS_DIR`. The ONE set the platform's placement and `@owlmeans/viable-materials`' asset plan
(which re-exports it) both read: a purpose in one list and not the other is an asset planned at a URL
nothing serves.

`materialIndexHelper` (pure, no clock, no locale):

- `entryOf(record | entry)` — platform keys dropped, `undefined`/`null` omitted, keys in one fixed
  order, `details` keys sorted.
- `render(entries)` — a `---` fenced JSON frontmatter `{ version: MATERIALS_INDEX_VERSION, entries }`
  (entries sorted by path, code-point order) and a readable table (File, Purpose, Type, Size,
  Status, Uses, Description). The same entries in any order give the same bytes, and
  `render(parse(doc)) === doc`, so a re-render that changed nothing changes no file.
- `parse(markdown)` — TOTAL: no frontmatter, bad JSON or an entry missing `path`/`name`/`size`/a
  known `status` yields fewer entries, never a throw; unknown keys are dropped through `entryOf`.
  A JSON string can never end the frontmatter early (a newline inside it is escaped).
- `textual(entry)` — whether a file's own bytes are text: its kind (`MATERIAL_TEXT_KINDS`), its type
  (`text/*`, `MATERIAL_TEXT_MIMES`) or, failing both, its extension (`MATERIAL_TEXT_EXTENSIONS`); a
  document (PDF, Word) is not — its text is its transcript.
- `relevant(entries, { purposes?, mentions? })` — usable entries only, index order; with neither
  every usable entry, otherwise purpose match OR a whole-name, case-insensitive mention of the name
  or path in one of the texts (`logo.svg` in "use logo.svg.", not in "biglogo.svg"/"logo.svg.bak").
- `render(entries, generated?)` / `parseGenerated(markdown)` — the OPTIONAL generated-documents
  section (`MaterialGeneratedDoc { path, title, kind }`, `kind` a `MaterialGeneratedKind`: `research`,
  `reference-summary`, `reference-design`, `skill`; `path` a workload path). Only a non-empty list
  adds a `generated` frontmatter key after `entries` and a "Generated documents" table, both sorted
  by path, one per path; without it the bytes are exactly those of an index that never had the
  section, so `MATERIALS_INDEX_VERSION` stays 1. `parseGenerated` is total like `parse`: an item
  without a path or with an unknown kind is dropped, a missing title reads as the path.

## Batches — files attached after initialization

A work card, a free-flight request and a steering message each carry ONE batch (`MaterialsBatchKind`:
`card` · `request` · `steer`): files, links, research requests and packages, stored in the projects bucket
inside the project folder and analysed only when the card starts or the run starts — saving or uploading
spends nothing.

| Name | Meaning |
|---|---|
| `MaterialsBatchState` | `open` (takes files) → `sealed` → `analysing` → `ready` (analysed, keepers placed) → `disposed`; `failed` (`lastError`). `ready`, `failed` or `sealed` is `open` again when a person attaches more while the owner is editable |
| `MaterialsBatchRecord(Schema)` | the platform's `project-material-batch` row: ids, `kind`, `ownerId` (the card id; a request/steer batch's own id), `scope` / `researchScope` (claimed, stored, read back), `state`, `readReferences`, `files`, `bytes`, `rejected`, `links` (`MaterialsBatchLinks { links, files, bytes, rejected }`), `generation` (+1 per admitted change), `analysedGeneration?`, `analysedAt?`, `analysedDigest?`, `placedAt?`, `disposedAt?`, `lastError?`, timestamps — a record schema like the row's |
| `MaterialsBatchView(Schema)` | the closed wire view the browser and a connector read: `id`, `kind`, `ownerId`, `state`, `readReferences`, counts, `links?`, `analysedAt?` / `disposedAt?` (ISO), `lastError?`, `entries` (`MaterialIndexEntry[]`, paths relative to the batch), `ledger?`, `generated?` |
| `MaterialsBatchSummary(Schema)` | `{ ownerId, kind, state, files, links }` — the board's paperclip read |
| `MATERIALS_BATCH_LIMITS` | per kind on the expanded set: card = `MATERIALS_LIMITS`; request 10 files · 50 MiB; steer 5 files · 25 MiB; `fileBytes` the slot binary ceiling for all |
| `MATERIALS_BATCH_LINK_LIMITS` | card = `MATERIALS_LINK_LIMITS`; request 5 links · 50 files · 50 MiB · 2 research · 5 results · 3 skills; steer all zero (no link is read) |
| `MATERIALS_BATCH_POLICIES` | `MATERIALS_UPLOAD_POLICY` narrowed to the kind's limits (a card's IS the new project's) |
| `MATERIALS_BATCH_PREFIX` / `_PREFIXES` | `cards` · `requests` · `steers` — a row's catalogue path is `<prefix>/<ownerId>/<path in batch>`; reserved for the new-project upload (`materialPathHelper.isReservedPath`, case-insensitive) |
| `MATERIALS_CARDS_DIR` · `MATERIALS_CARDS_MAP` | `docs/materials/cards` (a card's kept documents under `<CODE>/`) · `docs/materials/cards.json` (`MaterialsCardsMap(Schema) { version: MATERIALS_CARDS_MAP_VERSION (1), cards: [{ id, code, dir }] }`, written at placement — the prompt plugin finds a card's folder from its id) |
| `MATERIALS_BATCH_EDITABLE_STATUSES` | `planned`, `failed` — the card statuses whose batch takes files, links and the references switch |

`materialsBatchHelper` (pure; every name a safe storage segment — an owner id over
`MATERIALS_BATCH_OWNER_MAX` (64), a bad card code or an unknown kind is a `SyntaxError`): `limitsOf`,
`linkLimitsOf`, `policyOf`, `purposeOf(kind, ownerId)` (`card-<id>` / `request-<id>` / `steer-<id>`, the
scope's purpose segment), `researchPurposeOf` (`<purpose>-research`), `prefixOf` (`cards/<id>` …),
`relativeOf(path)` (the prefix stripped; any other path as is), `cardDirOf(code)`
(`docs/materials/cards/<CODE>`), `editableStatus(status)`.

## Limits and budgets

`MATERIALS_LIMITS = { files: 50, fileBytes: 12 MiB, totalBytes: 50 MiB }` on the EXPANDED set
(after unpacking), checked in the browser and enforced by the API. `fileBytes` IS
`SLOT_BINARY_MAX_BYTES` — one ceiling: a larger file could never be placed in a workload or read
back through `ReadBinaryFile`. `MATERIALS_UPLOAD_POLICY` is the `@owlmeans/upload` policy of every
runtime that checks them — the browser's and the SDK's precheck, the API services' session: the limits,
archives unpacked, `FileKind.Executable` refused (frozen; the platform's `viable-common` re-exports it).
`MATERIALS_BRIEF_TOKENS = 80_000` bounds the materials brief (the prompt plus the specification texts). String ceilings: `MATERIAL_PATH_MAX`, `MATERIAL_NAME_MAX`,
`MATERIAL_DESCRIPTION_MAX`, `MATERIAL_NOTE_MAX`, `MATERIAL_USES_MAX`.

## Tests

`tests/references.spec.ts`: the references wire values, the link budget and policy (the shared
binary ceiling), places, the path helper (reserved prefix, folders, skill names, document paths),
the ledger schema, total parse, render round trip, ids, merge and budget, the provenance schema and
reader through the index document, the scan (URLs in prose, markdown, brackets, `s3://`, dedupe and
order, cues and negatives in all eight languages), the researcher role in every role enumeration,
and the index's generated-documents section (today's bytes without it, round trip with it).
`tests/materials.spec.ts`: wire values, paths and limits (the shared binary ceiling), schema
accept/refuse cases (`null` optionals, strays, open `kind`/`target`/`details`, no `integer`, no
platform key in an entry), render determinism and round trip, the table, a total `parse`, relevance
by purpose and by mention, `ReadBinaryFile` in the payload schema with its deadline and timeout.
`tests/connect-materials.spec.ts`: `MATERIALS_UPLOAD_POLICY` and its precheck, `textual`, and the
connector's materials routes (the create with files, the upload tree without `open`/`abort`, the
reads, `ConnectMaterialUnknown`).
`tests/materials-batch.spec.ts`: the batch vocabulary, limits and policies per kind, the helper's names and refusals,
the reserved prefixes, the batch record/view/summary/map schemas.
