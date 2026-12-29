---
name: flows-and-records
description: "The contracts of the synaptic engine — the flow schema (nodes, bindings, transitions, conditions, routes, documents) and flowGraphHelper, a step's specification, plan, journal, pushback and hand-off, the agent roles and the documents they write (action sheet, fix ledger, hand-off), the project records (entities with typed attributes, screens, layouts, tests), how they are stored and linked, and the telemetry rows of a run."
metadata:
  purposes: agent, planning, data
  mentions: FlowSchema, FlowNode, FlowTransition, FlowBinding, FlowDocument, FlowRoute, flowGraphHelper, ViableFlow, StepSpec, ResolvedStep, StepPlan, StepOutcome, Handoff, AgentRole, RoleDefinition, ActionSheet, FixLedger, HandoffDocument, RecordKind, EntityRecord, AttributeRecord, ScreenRecord, LayoutRecord, TestRecord, KnowledgeProfile, recordHelper, FlowRunRecord, FlowActivationRecord, FlowEventRecord, FlowSchemaRecord
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-common — Flows and records

What an agent does is DATA. This package declares the shapes; `@owlmeans/viable` holds the runtime and the
catalogues; the platform, its Research panel and its Knowledge screen read the same types without the engine.
Everything here is runtime-free. How a flow behaves is the engine's own guidance (`flow-schemas`,
`synaptic-agent`, `roles-and-skills`, `project-records`, `engine-telemetry` in viable-agent).

## `src/flow` — the flow schema

| Name | What it is |
|---|---|
| `FlowSchema` | `flow`, `version` 1, `inputs`, `start`, `nodes`, `outputs?`, `limits?` |
| `FlowNode` | by `FlowNodeKind`: `synapse` (one agent), `operation` (deterministic; `host`, `once`), `flow`, `each`, `parallel`, `compose` |
| `FlowTransition` | `on` (outcomes), `to` (a node or `FlowEnd`), `when?`, `limit?`, `as?`, `effect?` |
| `FlowBinding` | `from` (`BindingSource`), `ref`, `pick?`, `form?`, `budget?`, `required?`, `or?` |
| `FlowDocument` | a flow with every sub-flow, resolved step, tool offer and tool text it can reach — what a run is bound to by its hash |
| `FlowRoute` | what an orchestrator composes: `goal` and steps of a group |
| `FlowResult`, `FlowProgress` | how a flow ended; one movement for whoever watches |
| `flowGraphHelper` | `edgesOf`, `reachableOf`, `beforeOf`, `aheadOf` (what a working node can still come to: what only a skip leads to is out), `flowsOf`, `endlessOf` — the engine's checks, a card's plan and the diagrams share it |
| `ViableFlow` | every flow's alias. A flow's alias is also its run's pipeline alias |

- `ANY_OUTCOME` (`*`) takes every outcome no earlier edge took, except `failed`: an error is taken by name or fails the run.
- Every cycle passes an edge with a `limit`; `endlessOf` answers the cycle that does not.
- `BindingSource` is the classification a reader sees: permanent, project, card, step, input, run, item, const.

## `src/synapse` — one step

`StepSpec` is the whole configuration of a synaptic agent: `role`, `goal`, `tags`, `plan?`, `inputs`, `outputs`,
`outcomes?`, `tools?`, `skills?`, `write?`, `audit?`, `validators?`, `human?`, `spawn?`, `limits?`, `effort?`.
`ResolvedStep` is the same with everything its role gives it; `StepOverride` is what a flow's node may set.
A running step's memory is `StepPlan` (`PlanItem` with `state` and `evidence`), `JournalEntry` and `Pushback`; what it
hands on is a `Handoff`, every claim with its source. `StepOutcome` names the ways any step may end; `OUTCOME_ORDER`
sorts them from best to worst, and a fan-out ends as its worst child did.

## `src/roles` — who, and the documents roles write

- `AgentRole` names seventeen roles; `RoleDefinition` binds one to a `ModelRole`, tools, skills and a write scope.
- `ActionSheet` (card slot `actions`) — the architect's decision per action: `execution` (endpoint, worker queue,
  scheduled job), `state`, `delivery` (immediate, polling, socket, none) and `security` (authentication, `guard`,
  `gate` with its permission and default class, organization, grants per record) — and `touch`, what each layer has to do.
- `FixLedger` (`fix-ledger`) — every attempt to make a failing test pass, read before each diagnosis.
- `HandoffDocument` (`handoff`) — what the steps of the last run told each other.

## `src/records` — what a project knows about itself

| `RecordKind` | Body | Slot, type | Link from a card |
|---|---|---|---|
| `entity` | `EntityRecord`: kind, typed `attributes`, `relations`, lifecycle | `entity`, `viable:record:entity` | `uses-entity` |
| `screen` | `ScreenRecord`: app, area, purpose, behaviour, look, actions, transitions | `screen`, `viable:record:screen` | `uses-screen` |
| `layout` | `LayoutRecord`: pattern, regions | `layout`, `viable:record:layout` | `uses-layout` |
| `test` | `TestRecord`: level, scenario, criteria, last run, `waits` (what another card is still to bring) | `test`, `viable:record:test` | `verified-by` |

- A record is a DOCUMENT of the project card, one per record, `ref` = its `key` (kebab case, `RECORD_KEY_PATTERN`).
  The key survives a rename; records name each other by key, a test names criteria as `<card code>/<criterion id>`.
- `RECORD_CATEGORY`, `RECORD_TYPE` and `RECORD_RELATIONSHIP` are the only mapping between kind, slot, type and link.
- `recordHelper`: `keyOf(name)`, `titleOf(record)`, `kindOf(category)`, `indexOf(kind, record)`.
- Every record and link is optional for every reader: `KnowledgeProfile` says what a project and a card hold, so a
  step knows what it must read from the code. Nothing backfills a project that has none.
- A record type declares no card field, so no list route and no board shows one.

## `src/telemetry` — what a run leaves behind

| Row | One per | Kept |
|---|---|---|
| `FlowSchemaRecord` | stored flow document, by hash; `current` marks what new runs use | always |
| `FlowRunRecord` | start of a run: `runId` + `seq`, totals, invocations, knowledge profile | `FLOW_RUN_RETENTION_DAYS` (180) |
| `FlowActivationRecord` | visit of a node, or a sub-agent: plan, journal, cycles, usage, outputs | the same |
| `FlowEventRecord` | tool call, model failure, wait, question, spawn, stop | `FLOW_EVENT_RETENTION_DAYS` (30) |
| `FlowTraceRef` | model call: which step of which run it was made for (`agent-trace.flow`) | the trace's own |

An activation is also the step's memory: a new episode, a resumed run and a restarted process all go on from it.

## Changing any of it

- Every schema version here is 1 and additions are optional: rows and documents of earlier runs stay readable.
- JSON schemas follow the package's rules (null optionals, closed objects). A new slot, link or document category is
  declared in `src/planning/schemas.ts` and gets its rule in `@owlmeans/planning-viable`.
- A changed schema, step, skill list or tool text changes the document's hash: new runs use the new one, a run in
  flight keeps the one it is bound to.

Specs: `flow-graph.spec.ts`, `records.spec.ts`.
