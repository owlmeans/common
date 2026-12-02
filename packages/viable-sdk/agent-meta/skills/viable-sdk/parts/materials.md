---
name: materials
description: Files through the connector — a new project's (create_project_with_files, stdio hosts only, never fully local; its disk read and precheck against MATERIALS_UPLOAD_POLICY, the create-attach-send-seal flow and the 45-second answer; list_materials and read_material on every host, ConnectorApi.materials) and a batch's — a work card's (attach_card_files, card_materials, remove_card_file), a request's (modify_project_with_files) and a steering message's (steer_agent_with_files), ConnectorApi.batches — and the listing presentations.
metadata:
  purposes: agent, client-api, data
  mentions: create_project_with_files, list_materials, read_material, materialsToolHelper, MaterialOutcome, MaterialsUploadOptions, uploadsMaterials, readsDisk, MATERIALS_ANSWER_MS, attach_card_files, card_materials, remove_card_file, modify_project_with_files, steer_agent_with_files, batchesToolHelper, BATCH_LOCKED_REFUSALS
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-sdk — Files

## A new project's files

`create_project_with_files { prompt, paths }` is offered where
`toolHostHelper.uploadsMaterials` — `readsDisk` (a stdio host, either target) and NOT target `local` AND
llm `local` (a project the parent agent develops with its own models: its files are already the
parent's). `list_materials { projectId? }` and `read_material { projectId?, path }` are `anyHost`.

- **Precheck before anything is sent.** `materialsToolHelper.inputsOf(paths, deps.dir)` walks each path
  (`uploadPathHelper.fromPaths` per path — absolute, or relative to the project directory, else the
  process's; a folder by its own name; links never followed; a path that cannot be read is an
  `unreadable` outcome, never a throw), then `precheck` against `MATERIALS_UPLOAD_POLICY`
  (`@owlmeans/viable-common`: 50 files, 12 MiB each, 50 MiB in all, programs refused, an archive one file of
  its own size). Nothing admissible: `Nothing was created` and no platform call.
- **Create, attach, send, seal.** `api.materials.create({ prompt, materials: totals, target, sessionId? })`
  (the delegated mode names an unattached session exactly like `create_project`), `deps.attach(P)` and —
  delegated — `ensureSession(deps, P)` BEFORE the first file, because the seal hands the drafting to the
  project's delegating session. `send` uploads `MATERIALS_UPLOAD_CONCURRENCY` (3) at a time
  (`MATERIALS_FILE_TIMEOUT_MS` per file), then seals whatever arrived; a refused seal asks
  `draft(P, true)` (Continue with what arrived). It never throws: every file is an outcome
  (`accepted`, `rejected` by the platform, `refused` before sending, `failed` after the retries,
  `unreadable`).
- **The 45-second rule.** The tool waits for the send at most `MATERIALS_ANSWER_MS` (35 s) from its
  start; past it, it answers the project status and `pending: true` — the upload goes on in this process
  and is sealed after its last file; `list_materials` and `project_status` are the statuses to read.
- Spends credits like `create_project` (the drafting); the description says so and that a second call
  creates another project. Structured: `{ project, files, pending, sealed }`.
- `list_materials` renders every row (purpose, status, reason phrased by `MATERIAL_REASON_PHRASES`, where
  placed, the description cut at 200) — a file fetched for a link is a row under `links/<nn>-<slug>/` —, the
  state (`MATERIALS_STATE_PHRASES`), then `materialsToolHelper.renderReferences(catalogue.references,
  catalogue.generated)`: a count line and one line per link (status, URL, folder, files, documents, reason),
  research request (status, query, report, sources, gap) and package (status, verdict, look-alike, reason),
  at most `REFERENCES_SHOWN` (20) of each, then the generated documents (path, kind, title). The `next:`
  line names the first usable file and the first generated document. A project with neither rows, state nor
  references says it was created without files; references alone (nothing usable yet) say "nothing here to
  read yet". `read_material` answers the text untouched (a listing's raw set), a note for a transcript, a
  generated document (`source: generated`, read by the path `list_materials` prints) or a cut, and for media
  "carries no text".
- The in-process `/mcp` bridge answers every member but `upload`, which refuses naming the stdio connector.
  Listings present all three (`platformPresentation`: `PROJECT_WITH_FILES_OUTPUT`, `MATERIALS_OUTPUT` —
  with the optional compact `references { links, research, packages }` and `generated` —,
  `MATERIAL_TEXT_OUTPUT`); the hosted ones never offer the upload, the local plugin does.

## A batch: a work card's, a request's, a steering message's files

`ConnectorApi.batches` (`open`/`state`/`upload`/`remove`/`seal`/`view` over `connect.project.batches.*`) and
`cards.materials` (`get`/`read`) / `cards.references` are OPTIONAL members: an implementation written before
them, or a platform answering a bare 404, makes every batch tool answer `BATCHES_UNSUPPORTED` (a write adds
"Nothing was sent", the request/steer pair names `modify_project` / `steer_agent` for the words alone).
`batchesToolHelper.prepare(paths, dir, kind)` reads the disk and prechecks against
`MATERIALS_BATCH_POLICIES[kind]` before any call; `send` uploads `MATERIALS_UPLOAD_CONCURRENCY` at a time,
then SEALS whatever arrived (a refused seal is reported, never retried).

| Tool | Host | What it does |
|---|---|---|
| `attach_card_files { projectId?, card, paths }` | `uploadsMaterials` | resolves the card (code or id, any work type), opens its batch (`kind: card`; `readReferences: true` when the card's own text scans a link or a research cue — never switched off here), sends, seals, answers the outcomes + `renderBatch`; past `MATERIALS_ANSWER_MS` it answers `pending: true` and the upload goes on in this process. `WRITE`; ≤ 50 files |
| `card_materials { projectId?, card }` | every host | `cards.materials.get` → `renderBatch`: each file (path, purpose, status, phrased reason, where kept, description), the state (`BATCH_STATE_PHRASES`), whether its text is read, fetched-link counts, the ledger and generated documents; `null` batch → "carries no files". `READ_ONLY` |
| `remove_card_file { projectId?, card, path, confirm }` | every host | `confirm: true` required; reads the card's batch first (a path it does not carry → nothing opened), re-opens the batch, removes the upload by its session file, seals again in `finally`. `DESTRUCTIVE`, idempotent |
| `modify_project_with_files { prompt, projectId?, paths }` | `uploadsMaterials` | prechecks (≤ 10), opens a `request` batch, sends, seals, then `project.requestWithMaterials { prompt, batch }` — triaged like `modify_project`, an ATTENDED call (an identical repeat joins it, never uploads twice); nothing asked when no file arrived or the seal failed. Spends credits; `WRITE` |
| `steer_agent_with_files { prompt, projectId?, paths }` | `uploadsMaterials` | prechecks (≤ 5), opens a `steer` batch, sends, seals, then `project.steerWithMaterials { prompt, batch }`; links in the message are not followed; past the answer window the message follows its last file and a failure is `notify`'d. `WRITE` |

- **When files are read** is said in every description: `CARD_FILES_READ` (at the card's START, disposed of once
  it completes, only its web assets and Markdown documents kept), `REQUEST_FILES_READ` (with the words, screenshots
  shown to the coding agent, disposed of when the change finishes or with the filed cards), `STEER_FILES_READ`.
- **Refusals**: `materials-batch:locked:<status|state>` is phrased by `BATCH_LOCKED_REFUSALS` (a running card or a
  member of a running container; a completed card — Reset first; a request/steer batch already sent); any other
  locked reason reads as "only a planned or failed card takes files".
- The in-process `/mcp` bridge serves every batch member but `upload` — the hosted editions offer
  `card_materials` and `remove_card_file`, never the uploads. Listings present them (`platformPresentation`:
  `CARD_MATERIALS_OUTPUT` — a compact batch: state, references switch, counts, entries, ledger, generated, never
  ids, owner or scope —, `CARD_FILES_OUTPUT`, `CARD_FILE_REMOVED_OUTPUT`, `REQUEST_WITH_FILES_OUTPUT` (the request
  status + outcomes), `STEER_WITH_FILES_OUTPUT`); `LISTING_TOOLS`
  marks `attach_card_files` / `steer_agent_with_files` adding, `remove_card_file` replacing,
  `modify_project_with_files` rewriting.
