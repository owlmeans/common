---
name: work-documents
description: "The documents that make a card's delivery checkable — acceptance flows and criteria with the one criterion-status reading and the build order of slices, gaps, the test and run reports, the run outcome with unavailability records, the design's flow contract, and the attributes a story adds to a shared type."
metadata:
  purposes: planning, agent, data
  mentions: AcceptanceDocument, AcceptanceCriterion, AcceptanceFlow, criterionStatusHelper, makeAcceptanceModel, AcceptanceModel, AcceptanceSlicesInvalid, CardGapsDocument, GapKind, TestReportDocument, RunReportDocument, RunOutcome, CardOutcome, Unavailability, FlowContract, FlowContractStep, WorkcardDesignTypeAttribute
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-common — Acceptance, gaps, reports and outcomes

What a card must make true (`acceptance`), what it does not do yet (`gaps`), what its last runs said
(`test-report`, `run-report`) and what a build returns (`RunOutcome`); what the analysis drafted
before confirm (`creation-plan`) and where every stated requirement stands (`ledger`) are the
`creation-ledger` part's. Types, record schemas and pure helpers only, in the barrel
(`src/{acceptance,gaps,outcome,reports}/`, `src/design/flow/`): `@owlmeans/viable` writes the
documents, the platform stores them, the board and the connector read them — and every reader gets the same status from the same
helper, never from a stored copy.

## The document categories

| `ViableSpecCategory` | Body | Version · schema | Notes |
|---|---|---|---|
| `acceptance` | `AcceptanceDocument` | `ACCEPTANCE_VERSION` · `AcceptanceDocumentSchema` | a work card's flows and criteria |
| `gaps` | `CardGapsDocument` | `CARD_GAPS_VERSION` · `CardGapsDocumentSchema` | fixed or waived; only a FIXED one may leave (`gapIdHelper.removable`), `issued` keeps its id from being given again |
| `test-report` | `TestReportDocument` | `TEST_REPORT_VERSION` · `TestReportDocumentSchema` | read-only to a person |
| `run-report` | `RunReportDocument` | `RUN_REPORT_VERSION` · `RunReportDocumentSchema` | read-only to a person; a card or a container |
| `sub-spec` | Markdown | — | one per app of a container without members: category `sub-spec`, the app in the document's `ref` — never a category of its own |
| `ledger` | `RequirementLedger` | `REQUIREMENT_LEDGER_VERSION` · `RequirementLedgerSchema` | a display snapshot a gate wrote |
| `creation-plan` | `CreationPlan` | `CREATION_PLAN_VERSION` · `CreationPlanSchema` | on the project card, before confirm |

Every shape version is 1 and changes only on the operator's explicit request. The type schemas'
slot sets (`VIABLE_WORK_SLOTS`, `VIABLE_PROJECT_SLOTS`) do not declare these categories: a host that
stores them seats revisioned JSON slots over these schemas and versions itself, because a planning
service refuses a document in an undeclared slot.

## Acceptance — flows and criteria

- **Ids** (`ACCEPTANCE_*_PATTERN`): a story card has one flow `F1` (`ACCEPTANCE_STORY_FLOW`) and
  criteria `C<n>`; a monolithic spec has flows `F<n>` with `F<n>.C<m>`, the cross-flow rules `X`
  (`ACCEPTANCE_CROSS_FLOW`) with `X.C<m>`, and an app's own criteria under the app's name
  (`<app>.C<m>`). A criterion induced from a person's gap carries that gap's id
  (`ACCEPTANCE_INDUCED_PREFIX` `G`: `G3`, `F2.G3`) — never minted, never raising a `C` mark.
- **A new id is never one given before** — a tagged test written for a removed criterion must not prove
  its successor. Every writer mints through **`acceptanceIdHelper`**: `nextCriterionId(doc, flow?, taken?)`
  (`C<n>` without `flow`, `<flow>.C<n>` inside a monolith's flow) and `nextFlowId(doc, taken?)` answer
  past the document's optional high-water marks `issued?: AcceptanceIssued { flows?, criteria?,
  flowCriteria? }` and every id it names anywhere (ids, `dependsOn`, strings ending `/<id>`) plus `taken`;
  `mintCriterionId` / `mintFlowId` also record the id; **`carry(previous, next)` on every write** keeps
  the previous marks, so a removed id stays given. A document without marks falls back to the highest
  id it names; marks only rise.
- **`AcceptanceCriterion`** `{ id, statement, kind: CriterionKind (rule | api | ui | integration),
  requirements, verify: VerifyMethod[] (unit | integration | e2e | exploration | manual), status,
  evidence?, origin? (analyst | design | person | restore), assumption?, gap? }`. `requirements` is `[]` only
  for an analyst's navigation criterion. `gap` (`GAP_ID_PATTERN`) marks a TEMPORARY criterion a restoration
  induced from that person's gap: it lives while its gap does (`gapInductionHelper.retired`), counts in the
  outcome, never in `tallyOf`; a person may clear `gap` (keep it as their own criterion), never set or change it. **`evidence` is appended** by gates, the test runner and
  explorers (`CriterionEvidence` — `kind`, `ref`, `runId`, `method`, `verdict` pass | fail, `at`,
  `flaky?`) and never edited; a person never writes it.
- **`AcceptanceFlow`** `{ id, title, narrative, area?, app?, step?, dependsOn?, creates?, reads?,
  requirements, criteria }`. `step` is the main-flow step that names it (ties in the build order);
  `creates` / `reads` are entity names.
- `specificationHash?` (a monolithic spec): a specification text whose digest differs was edited by a
  person since — the flows are stale until Realign re-derives them, keeping their ids.

**One status reading.** `criterionStatusHelper.compute(criterion, evidence, gaps)` is pure and
clock-free, and a stored status other than `waived` is never trusted. In order: `waived` when the
criterion is (the person's decision sticks); `blocked` while an open gap names it that is not a
failing test; `failing` while an open `failing-test` gap names it; then the latest evidence per method
(by `at`, a tie to the later entry, each item counted once): any `fail` → `failing` (`waived` when a
waived gap names it); every method of `verify` passing → `passing` (no method listed: any pass);
`waived` when a waived gap names it; else `unverified`. `CRITERION_MET_STATUSES` (`passing`,
`waived`) is what completion counts as met.

**The build order.** A model over one document, built where it is needed and never stored:
`makeAcceptanceModel(doc).slicePlan()` → `{ slices, unsliced }` (throws `AcceptanceSlicesInvalid`);
`.sliceIssues()` never throws. Only `F<n>` flows are slices (`ACCEPTANCE_SLICE_FLOW_PATTERN`).

- An explicit `dependsOn` is a HARD edge. Creator-before-reader is SOFT: a flow reading an entity
  waits for the flows creating it (names trimmed, case-blind; a flow creating the entity itself waits
  for no other creator), and an inferred edge that would close a circle is dropped — the edges that
  agree with the build-order key are tried first, so of two flows that create and read each other's
  entities the earlier is built first. Only a circle of explicit `dependsOn` is a `cycle`.
- Ties: the earlier main-flow `step` (a flow without one last), then the lower flow number, then the id.
- `AcceptanceSlice` `{ flow, order, title, area?, app?, step?, after, creates, reads, requirements,
  criteria, rules }` — `after` the flows built first, `requirements` the flow's own plus its
  criteria's, `rules` the cross-flow `X.C<m>` that verify a requirement placed on it. An app's own
  criteria and the rules that attach to no slice are `unsliced` — the run gate proves them.
- A cycle or a dangling `dependsOn` throws `AcceptanceSlicesInvalid` (a `ResilientError`, `issues`
  of `AcceptanceSliceIssueKind` `cycle` | `dangling`); the approval gate lists the same issues as open.

## Gaps

`Gap` `{ id: G<n>, criterion?, requirement?, kind, evidence: EvidenceRef[], owner?: { slice?, files,
symbols }, proposedFix?, status: open | fixed | waived, note?, by?: engine | person }`. `GapKind`:
`conflict`, `capability`, `missing-artifact`, `failing-test`, `decision-needed`, `stall`. A gap names
what a card does not do instead of hiding it in a warning: a person edits `proposedFix` and `note`,
waives an open gap and reports one of their own; only a fixed one is removed — by a person, or by the next Fix gaps.
`Gap.proposal` (`GapProposal`, optional) is the fix a restoration proposed, with a `question` where the person decides it
(`GapAnswer`: `accept`, `waive`, `keep`); the platform alone writes it. `gapQuestionHelper` (`src/gaps/questions.ts`) is the
one reading: `open` (questions nobody answered), `answer` (pure: the document with the answers, the refused ids), `due` (the
gaps whose fix is decided and that no open criteria or requirements question of the same criterion or requirement, or
of the same slice unless it only adds a criterion, shapes — worked on while other questions wait), `kept`,
`idOf`/`cardOf` (a question's id names its card). `withoutProposals` strips `proposal` and `induction`, `withProposalsOf`
carries both back from the stored document: a person's edit never writes either.
`Gap.induction` (`GapInduction { of, criterion?, statement?, hint?, at }`, the platform's alone) is what a restoration made
of a person's gap that names no criterion: the criterion it is worked as (`criterion`, `statement`), or the hint of what
its note lacks (`GapHint`: `empty` | `outcome` | `place` | `actor` | `example` | `scope`); `of` is the digest of the note and
proposed fix it was made from. `gapInductionHelper` (`src/gaps/induction.ts`): `digestOf` (FNV-1a over the NFKC-lowercased,
whitespace-collapsed note + proposed fix), `blank` (fewer than `GAP_NOTE_MIN_LETTERS` letters), `idOf(gapId, flow?)`,
`isOwnId`, `own` (by the person, naming no criterion or its own induced id), `hinted` (a hint whose digest still matches —
waiting for the person's edit), `retired(acceptance, gaps)` → the document without the induced criteria whose gap is gone
or waived, or whose induction names them no more (a fixed gap keeps its criterion until it is removed), and the ids dropped.
`GapProposal.induced` marks the proposal of such a criterion — never asked.
`GAP_FAILING_KINDS`
(`failing-test`) makes a criterion `failing` — the fix is code; every other open kind makes it
`blocked` — a decision, an artifact or a capability comes first.

## Reports

- **`TestReportDocument`** `{ version, methods: TestMethodReport[] }` — the last run of each
  verification method: `{ method, runId, at, status, passed, failed, skipped, reportRef?, criteria:
  CriterionResult[] }`. `TestMethodStatus`: `passed`, `failed`, `error` (the run itself broke — a file
  that does not load, a stack that does not start), `unavailable` (the method could not run here),
  `stopped`. `CriterionResult { criterion, status: passed | failed | skipped, tests, message? }` joins
  the tagged cases per criterion (`verification` part, Criteria tags).
- **`RunReportDocument`** `{ version, runId, at, gate, slices: RunSliceReport[], criteria:
  CriterionDelta[], unavailable, built?, removed?, usage }` — what the last build run did; a slice is
  `built`, `gaps`, `failed`, `not-built` or `skipped` (with `reason?`, `rounds?`).

## The run outcome

`RunOutcome` `{ version: RUN_OUTCOME_VERSION, run: { gate: pass | fail, reportRef, broken? }, cards:
CardOutcome[] }` is what every build returns, one outcome per card it built or meant to build; the
platform's run terminal maps a card outcome to a transition. `run.broken` — the run gate ended with a
build or boot failure open (the tree does not build or start); `false` — every app built and booted;
absent on a build from before it (unknown). `CardOutcome` `{ cardId, code, flow?,
status: passed | gaps | failed | not-built, reason?, criteria, gaps, unavailable, built:
BuiltInventory { files, pieces }, removed, usage: UsageSummary { calls, inputTokens, outputTokens,
cachedTokens, ms, costUsd? } }` replaces warning text and undelivered labels. Schemas exist for the
parts a store keeps (`UnavailabilitySchema`, `BuiltInventorySchema`, `UsageSummarySchema`).

**`Unavailability`** — what a run could not reach and when trying again makes sense: `{ id, ref: {
kind: material-reference | grant | probe, id }, requirements, members, evidenceVersion, reason,
retryWhen: { kind: credentials | source | grant | after | artifact-changed, at? }, decidedAt }`.
`UnavailabilityReason`: `private`, `not-found`, `refused`, `timeout`, `rate-limited`, `unreachable`,
`confirmed-absent`, `local-adapter-broken`. Stored durably and reused on a replay, so one outage is
decided once; a changed `evidenceVersion` decides again. A generated error string never certifies an
outage — a probe decides.

## The flow contract (`WorkcardDesign.flow`)

`FlowContract` `{ flows: [{ id, unit?, steps }], entities? }` — each main-flow step with the seams it
crosses, screen to resource. Every seam names a piece of the SAME design by its own key, so a
deterministic validator checks that each exists and that neighbouring hops are wired:

- `FlowContractStep` `{ text, actor: FlowStepActor (person | system | agent | worker), screen?
  (entrypoint alias), action?, store? (path), endpoint?, model? (path), resource? (path), guard?
  (alias), audience?, creates?, reads?, prerequisites?, criteria }`. **`endpoint` is a route (`POST
  /tasks`) or a protocol alias; the hop audit resolves either to its handler.** `audience` is the area
  key whose people the screen serves and the endpoint answers — a screen may call only an endpoint
  whose audience includes its area. `criteria` are the ids the step proves: the design refs the
  ledger reads. A step names only the seams it crosses.
- `FlowContractPrerequisite { kind: record | config | credential | seed, name, note? }` — shown at
  confirm and on the card; a `record` is checked against an earlier step that produces it.
- `FlowContractEntity { name, storage?, creator? }` — `creator` is a hop (`F1#2`; `US-1.F1#2` in a
  run design that builds several units) or `FLOW_SEED_CREATOR` (`seed`).
- Hop `n` of flow `F` is `hop:F#n` for a plan and its audit (`FLOW_HOP_PREFIX`).

The contract is optional on a design, every field but the step's `text`, `actor` and `criteria` is
optional in `FlowContractSchema`, and `WORKCARD_DESIGN_VERSION` does not change for it.

## Attributes a story adds to a shared type

`WorkcardDesignType.attributes?: WorkcardDesignTypeAttribute[]` `{ name (camelCase, English, ASCII),
type, mandatory?, note? }` — what the type catalogue grows by once the story is built; absent adds
nothing. `type` is the catalogue's notation: a scalar (`string`, `number`, `boolean`, `date`), `list
of <X>`, a closed set `one of a | b | c`, or another catalogued type's name. The flag is `mandatory`,
never `required` (core: a model-answer property is never named like a schema keyword).

## Tests

`acceptance.spec.ts` (the status order, ids, the schema) · `acceptance-ids.spec.ts` (marks, minting,
carry across a removal, ids named anywhere, the optional schema field) · `acceptance-slices.spec.ts` (hard and soft
edges, no cycle from creator-before-reader, ties, rules and unsliced, the typed error) ·
`documents.spec.ts` (the seven categories, every version 1, gaps, reports, outcome, creation plan, an
optional flow contract) · `flow-contract.spec.ts` · `design-type-attributes.spec.ts` · `gap-questions.spec.ts` (the
questions, the induction strip and carry, `gapInductionHelper`).
