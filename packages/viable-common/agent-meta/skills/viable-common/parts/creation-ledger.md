---
name: creation-ledger
description: "What the analysis drafts before confirm and where every stated requirement stands — the creation plan (story drafts or a monolithic spec's flows and sub-specs), the creation mode and its proposal (creationModeHelper), the requirement decisions, the requirement ledger (ledgerHelper.derive), its row statuses, the gates G1 approval, G2 design and G3 completion, the summary counts, and mergeDecisions, which never lets an analyst's proposal replace a person's decision."
metadata:
  purposes: planning, agent, data
  mentions: CreationPlan, CreationDraft, CreationSubSpec, CreationMode, creationModeHelper, CREATION_MODE_DEFAULT, RequirementDecision, RequirementLedger, LedgerRow, LedgerCriterion, LedgerGate, LedgerSummary, ledgerHelper, mergeDecisions, REQUIREMENTS_REVIEW_THRESHOLD
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-common — The creation plan and the requirement ledger

The `creation-plan` document (on the project card, before confirm) and the `ledger` snapshot use the
categories and versions of the `work-documents` part; the criteria they read are its acceptance
criteria, with their status from `criterionStatusHelper` (the `gaps-and-outcome` part).

## The creation plan and mode

- `CreationMode` (`stories` — each story its own card; `monolith` — one spec whose flows and criteria
  live in its `acceptance`, split by app into sub-specs) is a wire value.
- `CreationPlan` `{ version, mode, drafts, grouping: SpecGrouping, decisions, acceptance?, subSpecs?
  }`. A `CreationDraft` (a `WorkcardDraft`) carries `ref` (`D<n>` — what the grouping names until
  confirm files the card), `kind` (a `UserStoryKind` or `suggested` — a draft the person approves or
  drops), `order`, `after?`, `requirements`, `criteria` (`C<n>`, filed as the card's `acceptance` flow
  `F1` on confirm) and `primary?` (the landing candidate). Monolith mode carries no drafts: the
  spec's `acceptance` and one `CreationSubSpec { app, body }` per app.
- `creationModeHelper` — `appsOf(structure)` (the parts that serve areas), `propose({ structure,
  requirements })` → `{ suggested, reasons: apps | requirements, apps, requirements? }`, monolith
  suggested from `CREATION_MONOLITH_APPS_MIN` (2) apps or `CREATION_MONOLITH_REQUIREMENTS_MIN` (25)
  stated `story` and `rule` requirements; `inForce(choice)` — a known choice, else
  `CREATION_MODE_DEFAULT` (`stories`). A proposal is only a suggestion: the person's agreement fixes
  the mode.

## The requirement ledger

- **`RequirementDecision`** `{ id, kind: not-planned | withdrawn | waived, reason (never empty), by:
  person | analyst, at }` lives on `RequirementsDocument.decisions` (`RequirementDecisionSchema`). A
  gate counts only a person's decision; an analyst's is a proposal.
- **`ledgerHelper.mergeDecisions(...lists)`** — one decision per id, the last recorded winning,
  except that a person's decision is never replaced by an analyst's proposal; copies, ordered by id.
  `derive` reads every list with this rule, and every writer that combines decision lists (the
  creation review, a reconciliation's withdrawals) goes through it, so the person's decision survives.
- **`ledgerHelper.derive(source)`** — `LedgerSource { requirements, cards: LedgerCardSource[],
  placements? }` → `RequirementLedger { version, rows, criteria }`, derived and never edited. A row
  per stated requirement (a card's own `S`/`M` requirement under its `card`); placements from the
  project's `stories`, a story card, a monolith's flows (`flow` `F<n>`, `rule` `X`, `sub-spec` `<app>`),
  the platform (a `platform` or `unsupported` requirement, by itself) and extra placements. One
  `LedgerCriterion` per criterion of every card: ref `<card>/<criterion>`, `design` (cited by a flow
  contract step's `criteria` or `designRefs`), `tests` (the last report's tagged cases), the open
  `gaps`, the status recomputed by `criterionStatusHelper`.
- **Row status**, furthest first: a person's decision (`withdrawn`, or `not-planned` / `waived` with a
  reason) → `gap` (an open gap names it — on one of its criteria or on the requirement alone, so a
  requirement never reads `verified` while one is open) → `verified` (every criterion met) → `designed` →
  `specified` → `placed` → `open`.
- **Gates** (`LedgerGate { gate, ok, open: LedgerGateIssue[], advice? }`): `approval` (G1) — every
  `story` and `rule` requirement placed or decided away by the person; at
  `REQUIREMENTS_REVIEW_THRESHOLD` (80) or more of them not decided away it advises `split-project`,
  never a refusal. `design(ledger, card?)` (G2) — every criterion cited by the design, every placed requirement
  named by a criterion. `completion(ledger, card?)` (G3) — every criterion passing or waived, or
  covered by an open gap. `summary` — the counts a person sees (stated, delivered, in progress, open,
  gaps, not planned, waived, withdrawn, platform), partitioning every row.

## Tests

`creation-mode.spec.ts` (the proposal, the mode in force) · `ledger.spec.ts` (placements, criteria,
row statuses, G1–G3, a person's decision surviving a later analyst decision, `mergeDecisions`,
purity, the requirements document's `decisions` and `alsoQuoted`) · `documents.spec.ts` (the creation
plan in both modes).
