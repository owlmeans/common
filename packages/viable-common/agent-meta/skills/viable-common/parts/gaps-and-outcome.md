---
name: gaps-and-outcome
description: "Where a card stands — the one criterion-status reading, its gaps (kinds, the four texts, causes, proposals, questions, inductions), the retry log of what the agent tried on what failed, and what a build returns: the run and card outcome with unavailability records."
metadata:
  purposes: planning, agent, data
  mentions: criterionStatusHelper, CRITERION_MET_STATUSES, CardGapsDocument, GapKind, GapCause, GapProposal, gapTextHelper, gapQuestionHelper, gapInductionHelper, CardAttemptsDocument, AttemptEntry, attemptsHelper, RunOutcome, CardOutcome, Unavailability
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-common — Gaps, tries, criterion status and outcomes

Where a card stands: the status of each criterion, what the card does not do yet (`gaps`), what the agent tried
on what failed (`attempts`) and what a build returns (`RunOutcome`). The documents' categories, versions and
schemas, the criteria themselves and the reports are the `work-documents` part's. Pure types and helpers in the
barrel (`src/{acceptance,gaps,attempts,outcome}/`).

## The criterion status

**One status reading.** `criterionStatusHelper.compute(criterion, evidence, gaps)` is pure and
clock-free, and a stored status other than `waived` is never trusted. The first rule that holds answers:

| # | When | Status |
|---|---|---|
| 1 | the criterion is waived — the person's decision sticks | `waived` |
| 2 | an open gap names it that is not a failing test | `blocked` |
| 3 | an open `failing-test` gap names it | `failing` |
| 4 | the latest evidence of any method is not a `pass` | `waived` when a waived gap names it; `failing` when it is a `fail`, or a `blocked` check whose method last saw it `fail`; else — only checks nobody could make — `unverified` |
| 5 | the latest `exploration` passes — the check in the running app proves a criterion of ANY method — or the latest evidence of every method in `verify` does (no method listed: any pass), or a passing entry with `proof: true` whose method still passes | `passing` |
| 6 | a waived gap names it | `waived` |
| 7 | otherwise | `unverified` |

The latest is by `at`, a tie to the later entry, each item counted once: a test that fails after the check in the
app makes the criterion `failing` again. A `blocked` check says that nobody could look: it takes a pass away and never
reads as a failure of its own, and a later proof takes its place:
a browser test (`e2e`) that passed after it, and at any time a server test written for a criterion no browser can show
(`CriterionEvidence.proof`). `CRITERION_MET_STATUSES` (`passing`, `waived`) is what completion counts
as met.

## Gaps

`Gap` `{ id: G<n>, title?, cause?, criterion?, requirement?, kind, evidence: EvidenceRef[], owner?: { slice?, files,
symbols }, proposedFix?, status: open | fixed | waived, note?, by?: engine | person, editedBy?: person }`. `GapKind`:
`conflict`, `capability`, `missing-artifact`, `failing-test`, `decision-needed`, `stall`. A gap names
what a card does not do instead of hiding it in a warning: a person edits `proposedFix` and `note`,
waives an open gap and reports one of their own; only a fixed one is removed — by a person, or by the next Fix gaps.

**A gap is read with four texts** — `title`, `cause`, `proposedFix`, `note`:

- `cause` is `GapCause { kind, text, ref?, root? }`: `GapCauseKind` `finding` | `check` (the agent's check in the running
  app) | `test` | `capability` | `design` | `unbuilt` | `outage` | `decision` | `circle` (the agent tried and went round);
  `ref` the evidence's address; `root` the gap of the card this one waits for: its criterion was not checked, or cannot be met, before that one is settled —
  never a failure of its own. `title` and `cause` are the engine's alone.
- `by` is who REPORTED the gap and never changes; `editedBy: person` says a person rewrote its fix or note, and the
  engine writes neither again — an emptied text included.
- **`gapTextHelper`** (`src/gaps/text.ts`): `complete(gap)` fills each missing text from the gap's kind, evidence,
  criterion, requirement and owner (of an edited gap only the title and the cause) and changes nothing it has; it is
  for READING and for a gap the engine writes — a person's own gap is never stored with a filled text, because
  `gapInductionHelper` reads its note and fix as the person's words. `titleOf`, `edited`, and `groups(gaps)` — the
  roots in document order, each with the gaps whose `cause.root` names it, every gap once.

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

## The retry log

`CardAttemptsDocument` `{ version, entries, counts?, resets? }` — what the agent tried on each thing that failed, so
no try is made twice and one hopeless target closes instead of taking the whole run.

- `AttemptEntry` `{ id: A<n>, target, criteria?, gap?, item?, stage: development | tests | fix-gaps, runId, at, failed:
  { summary, ref? }, proposed, wrote: [{ path, before, after }], result, observed?, circle?: { of, why } }`. `proposed` is
  the solution stated before anything was written; `before` / `after` are content hashes (`null` — no file).
- `AttemptResult`: `fixed`, `still-failing`, `new-failure`, `reverted`, `nothing-written`, `check-corrected` (the try
  objected to the check, and the check made again passed).
- **`attemptsHelper`** (`src/attempts/log.ts`, pure, a `null` log reads as empty): `targetOf` builds an address —
  `criterion:<id>`, `gap:<id>`, `finding:<key>`, `test:<file>#<name>`, `build`; `append` gives the id and cuts the texts;
  `of`, `countOf`; `stateCircleOf(document, target, wrote)` — the earlier try after which, or before which, the written
  files stood exactly so (a set that wrote nothing repeats the latest try); `closed` — more than `ATTEMPT_CIRCLES_MAX` (2)
  circles; no number of tries closes a target. `reset(document, target, at)` starts the counting again and keeps the entries.
- Bounds: `ATTEMPTS_PER_TARGET` (12 entries kept; dropped ones still count in `counts`), `ATTEMPT_TEXT_CHARS` (600),
  `ATTEMPT_WRITES_MAX` (40). The helper applies them, never the schema.

## The run outcome

`RunOutcome` `{ version: RUN_OUTCOME_VERSION, run: { gate: pass | fail, reportRef, broken? }, cards:
CardOutcome[] }` is what every build returns, one outcome per card it built or meant to build; the
platform's run terminal maps a card outcome to a transition. `run.broken` — the whole check ended with a
build or boot failure open (the tree does not build or start); `false` — every app built and booted;
absent on a build from before it (unknown). `CardOutcome` `{ cardId, code, flow?,
status: passed | gaps | failed | not-built, reason?, criteria, gaps, unavailable, built:
BuiltInventory { files, pieces }, removed, unbuilt? (keys of the plan items left unfinished — a card with one is not
done, whatever its criteria say), usage: UsageSummary { calls, inputTokens, outputTokens,
cachedTokens, ms, costUsd? } }` replaces warning text and undelivered labels. Schemas exist for the
parts a store keeps (`UnavailabilitySchema`, `BuiltInventorySchema`, `UsageSummarySchema`).

**`Unavailability`** — what a run could not reach and when trying again makes sense: `{ id, ref: {
kind: material-reference | grant | probe, id }, requirements, members, evidenceVersion, reason,
retryWhen: { kind: credentials | source | grant | after | artifact-changed, at? }, decidedAt }`.
`UnavailabilityReason`: `private`, `not-found`, `refused`, `timeout`, `rate-limited`, `unreachable`,
`confirmed-absent`, `local-adapter-broken`. Stored durably and reused on a replay, so one outage is
decided once; a changed `evidenceVersion` decides again. A generated error string never certifies an
outage — a probe decides.

## Tests

`acceptance.spec.ts` (the status order) · `documents.spec.ts` (the gaps and outcome shapes) · `gap-ids.spec.ts` ·
`gap-questions.spec.ts` (the questions, the induction strip and carry, `gapInductionHelper`) · `gap-text.spec.ts`
(the four texts, `groups`) · `attempts.spec.ts` (the retry log).
