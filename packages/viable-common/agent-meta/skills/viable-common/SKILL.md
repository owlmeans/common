---
name: viable-common
description: How to use @owlmeans/viable-common — the Viable platform's runtime-free contracts — planning cards and flows (work-card types, containment, documents, landing-gate and tenancy fields), refusals, the app map and project structure, slot commands, layouts and metadata keys, target integrity and the test tree, connector routes, client editions, the intent hand-off (`./intent`), legal dates (`./legal`), conversion vocabulary, materials, stack, blueprint and grant vocabulary, skill and persona names, design and scaffold shapes, stated requirements and the requirement ledger, acceptance criteria, gaps, run outcomes and reports, the creation plan, the testing contract (check jobs, test stack, report readers, criteria tags, port plan), schema and wire-version rules. Auto-invoked when importing a viable card type or flow, a slot command, a material, connector, client or conversion type, an acceptance, gap, outcome, report, ledger or testing helper, a target-integrity helper, or any *Schema this package exports.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-common

**Layer:** Cross-cutting domain (contracts only)
**Install:** `"@owlmeans/viable-common": "^0.2.8"` in `dependencies`
**Subpaths:** `.` · `./slot` · `./connect` · `./convert` · `./integrity` · `./intent` · `./legal` · `./iam-console` — the barrel
re-exports every subpath except `./intent`.
**Runtime-free:** no `@langchain/*`, no filesystem, no Ajv at run time (a devDependency, for the
tests that compile the schemas); it depends on the packages under Depends On and nothing else.

Every name the Viable platform puts on a wire, on a volume or in a prompt is declared here once,
and the runtimes that must agree about it — the platform's API services, the agent, the
publisher/production runtime and the connector SDK on somebody's laptop — read the same
declaration. A vocabulary copied instead of imported is how one tree gets two totals, one refusal
two spellings and one ceiling two values.

**Names, not agent-only data.** The BROWSER imports this package, so everything in it ships in
every visitor's bundle. Data only the AI agent library reads — skill bodies and their order,
persona prompt policies, the blueprint table and its resolution, the BA model-answer schemas
— belongs in `@owlmeans/viable`. What stays here is what another package's contract references by
type: the `ViableSkill` / `ViablePersona` enums and the `Blueprint` types and vocabulary that
execution state and card fields name.


## Record interaction contracts

`RecordInteractionPlan` and `RecordInteractionPlanSchema` describe domain destinations and contextual
CRUDL capabilities: entity/owner, host screen/component, primary selection components, presentation
and record/parent bindings. `selectionComponents` carries actual list/board/picker source paths whose
record-open controls enter the same detail as its contextual actions; it is optional for legacy reads.
Optional `componentResponsibilities` assigns entity, roles, capabilities, scope and nested parent to
each allocated component. Roles are collection/detail/editor/owned-section/support; one component may
bind several entities. `WorkcardDesignApi.operations` optionally limits an endpoint group to the
current card's required list/get/create/update/remove operations. These additions preserve old plans.
Optional `interaction` fields on scaffold, design and target metadata preserve legacy reads; the
scaffold model answer requires one for each user story. `recordInteractionHelper` separates host menu
eligibility from editor route parameters. These are runtime-free contracts; generation prompts and
wiring implementations belong to viable-agent. Pipeline and shape-version constants remain 1.

## Key Exports

| Subpath | What it declares |
|---|---|
| `.` (barrel) | The planning module (`VIABLE_*_TYPE`, `VIABLE_TYPE_SCHEMAS`, `VIABLE_WORK_TYPE_SCHEMAS`, `VIABLE_FLOW_SCHEMAS`, `VIABLE_WORK_TYPES` / `VIABLE_CONTAINER_TYPES` / `VIABLE_LEAF_TYPES`, `VIABLE_WORK_FLOW`, `VIABLE_WORK_SLOTS`, `ViableWorkcardStatus`/`ViableProjectStatus` and their transitions, `ViableSpecCategory`, `ViableRelationship`, `ViableChannel`, `ViableTypeBy`, `ViableSpecOrigin`, `ViableInitScope`, `ViableProjectCard`/`ViableWorkcard` and the other work cards (`AnyViableWorkCard`), the card helpers and `viableWorkHelper` (its status predicates), the board lanes (`ViableWorkLane`, `VIABLE_WORK_LANE_OF`, `VIABLE_WORK_LANES`, `workLaneHelper`), a container's re-run (`WorkRerunScope` `failed` (`failed` and `design-failed`) \| `unfinished` (every member not completed) — a wire value — and `workRerunHelper`: `membersOf` the members a scope builds (a feature: its user stories; never one running, never one in the test stage — `developed` belongs to its card's own test run), `blockOf` `running` \| `member` (one of them runs alone), `scopesOf` what a card menu offers, `isScope`), the landing sentence helpers, the `Project*` refusals); the work documents and exchange shapes (`src/work/`: `WorkPlan(Schema)`, `TaskOperations(Schema)`, `WorkProposals(Schema)`, `ContainerSummary(Schema)`, `SpecGrouping`, `LooseCardAssignment`, `TriageResult`, `TypeFitAnswer`, below); `SlotMetadata` and the three metadata vocabularies (`metadataConfigs`, `metadataLists`, `metadataSecrets`), `BRANDING_ENV_KEYS` / `brandingEnv`; `ProjectArea` / `AREA_PATHS` / `AREA_ACCESS` / `AREA_TIER`, `ADMIN_PERMISSION` / `OPERATOR_PERMISSION`; the app map (`AreaKey`, `AreaDescriptor`, `STANDARD_AREAS`, `AREA_KEY_PATTERN`, `AREA_DEFAULT_LABELS`, `AppDescriptor`, `AppMap`, `ViableAppsDecision`, `SlotAppClaim`, `AppEndpoints`, `appMapHelper`, `MAIN_APP`, `APP_NAME_PATTERN`, `RESERVED_APP_NAMES`, `RESERVED_MOUNTS`, `TARGET_APP_MAX_INDEX`, `APP_DEFAULT_SPLIT`, the record schemas `AreaDescriptorSchema` / `AppDescriptorSchema` / `ViableAppsDecisionSchema` / `SlotAppClaimSchema` — below); the project structure (`ProjectStructure`, `StructurePart(Keys)`, `StructurePartKind`, `StructureRef`, `ViableStructureDecision`, `StructureIssue(Code)`, `StructureChange`, `projectStructureHelper`, `STRUCTURE_*`, their `*Schema`s — below); the person's choice (`CatalogueChoice` + `CatalogueChoiceSchema`); the tenancy contract (`ProjectTenancy`, `ViableTenancyDecision` (+ `origin?`), `OriginTenancyFacts`, `NO_TENANCY`, `tenancyHelper` (`tenancyOf`, `tenantedArea`), `TENANCY_QUOTE_MAX`, `ORIGIN_TENANCY_WORD_MAX` / `ORIGIN_TENANCY_LIST_MAX`); `ModelRole` and the viable `ExecutionState` (+ `originTenancy?`, `work?`), `WorkMode` / `WorkPolicy`; the `ViableSkill` / `ViablePersona` enums; the `Blueprint` layer types, `StackRef` / `StackPatch` (deep-partial per layer, `StackLayerPatch`), what one app is built under (`BlueprintPick`, `AppBlueprintsRef`, `AppBlueprintsEntry`, `AppBlueprintsLevel`, `appBlueprintsHelper`, `APP_BLUEPRINTS_*`, `AppBlueprintsSchema`, `BlueprintPickSchema` — below), `Blueprint` / `GameKind` / `WorkKind` / `BotKit` / `BotKitAction`, `BOT_PLATFORM_ID_FORMAT` / `BOT_PLATFORMS_MAX` (the card's platform ids), the deprecated `BotPlatform` enum (a verbatim 0.1 copy for code written against it — never new code), `CASE_QUOTE_MAX`, `DEFAULT_STACK_ID` / `STACK_META_KEY`, `landingGatePreferenceOf`; the target topology (`TopologyDescriptor` (+ `areas?`, `apps?`, `structure?`; a package's `part?` / `partKind?` / `purpose?`), `LAYOUT_TOPOLOGIES`, `topologyHelper` (`resolveTopology`, `packageForRole`), `topologyCardHelper` (`parseTopologyMeta`, `parseTopologyFile`, `frontmatterOf`, `renderTopologyCard`) — meaning in `/stacks`); the BA shapes (`connectingUserStoryHelper.mergeConnectingUserStories`; the stated requirements — `StatedRequirement`, `RequirementsDocument`, `RequirementPart` / `RequirementKind` / `RequirementSource`, `requirementsHelper`, `RequirementsDocumentSchema` / `StatedRequirementSchema`), the dev (`AccessBlock`, `AccessLevel`, `PermissionDefault`), UX, design and scaffold shapes and their schemas (with `WorkcardDesignBotHandler` / `WorkcardDesignBotTrigger`, `WORKCARD_BOT_TRIGGERS`, `workcardRuntimeHelper.botHandlersOf`; a job's schedule — `WorkcardDesignJobSchedule`, `jobScheduleHelper`, `ScheduleProblem`, `CRON_SHAPE`, `SCHEDULE_DEFAULT_TZ`; its planning trigger — `WorkcardDesignJobTrigger`, `JobTriggerOn`, `JOB_TRIGGER_TYPE`, `jobTriggerHelper`), `WorkcardDesignPort`; the content gate's vocabulary (`ModerationCategory`, `ModerationSubject`, `ModerationReviewer`, `ModerationInput`, the screen `ModerationScreen` / `ModerationScreenItem` and the rewrite `ModerationRewriteInput` / `ModerationRewrite` with their `*Schema`s, `moderationVerdictHelper.decideModeration`; reviewers resolve `ModelRole.SecurityExpert` / `JuniorSecurityExpert` — viable-agent `/moderation-gate`); the `docs/` metadata paths; `PreviewEventType` (error kinds plus `Analytics` — an analytics event a target's web posted through the preview reporter's channel; the target-side plugins live in `@owlmeans/viable-log`) and the `OwlMeansAnalyticsPayload` shape; the agent-output taxonomy (`agentPresentationHelper` — `classifyAgentMessage`, `isAgentMessageHidden`; `/agent-presentation`) and the spectator entry types; the card batch and the agent controls (`src/batch/`, below); the materials contract (`src/materials/` — `MaterialPurpose`/`Status`/`Removal`/`UseBy`/`UseTarget`, `ProjectMaterialRecord(Schema)`, `MaterialIndexEntry(Schema)`, `materialIndexHelper`, `MATERIALS_*`; the references — `MaterialLinkIntent`, `MATERIALS_LINK_LIMITS` / `_POLICY`, `MATERIALS_LINKS_PREFIX`, the `references.json` ledger (`ReferencesLedger(Schema)`, `referencesLedgerHelper`), `MaterialLinkDetails` + `materialLinkOf`, `materialPathHelper`, `referenceScanHelper`, `ModelRole.Researcher`; the batches of files attached after initialization — `MaterialsBatchKind`/`State`, `MaterialsBatchRef`/`Record`/`View`/`Summary` and their `*Schema`s, `MATERIALS_BATCH_*`, `MATERIALS_CARDS_DIR`/`_MAP` + `MaterialsCardsMap(Schema)`, `materialsBatchHelper`; part [materials](parts/materials.md)); the documents that make a delivery checkable (`src/{acceptance,gaps,attempts,outcome,reports,creation}/`, `src/ba/ledger*`, `src/design/flow/` — `AcceptanceDocument`, `criterionStatusHelper`, `makeAcceptanceModel` and `AcceptanceSlicesInvalid`, `acceptanceIdHelper` (new ids, never reused), `CardGapsDocument` / `Gap` and `gapTextHelper`, `CardAttemptsDocument` and `attemptsHelper` (the retry log), `TestReportDocument`, `RunReportDocument`, `RunOutcome` / `CardOutcome` / `Unavailability`, `FlowContract`, `CreationPlan` / `CreationMode` / `creationModeHelper`, `RequirementDecision`, `RequirementLedger` and `ledgerHelper`, their `*_VERSION` constants and `*Schema`s; parts [work-documents](parts/work-documents.md), [gaps-and-outcome](parts/gaps-and-outcome.md) and [creation-ledger](parts/creation-ledger.md)); the testing contract (`src/testing/` — `TestLevel`, `CheckJobKind`, `TestEnv` / `TEST_ENV_TABLE`, the check-job, test-stack and browser bodies, `TestRunReport` / `TestRunSummary`, `testReportHelper`, `testCommandHelper`, `checkJobAnswerHelper`, `junitHelper`, `reportBoundHelper`, `criteriaTagHelper`, `TestIdentity`, `TestArtifactsSidecar`, `TEST_*` and `BROWSER_SESSION_LIMITS`; part [verification](parts/verification.md)) |
| `./slot` | `SlotCommandType` and the `SlotFileCommand` / `SlotShellCommand` / `SlotGitCommand` / `SlotDatabaseCommand` sets; the shared Git results (`SlotGitStatus`, `SlotGitCommitResult`, `SlotGitCloneResult`, `SlotGitLogResult`) and the read-only `Changes` command (`SlotGitChangesArgs` → `SlotGitChanges` with `SlotGitChangedFile` entries); the kept-branch commands `Checkpoint` (`SlotGitCheckpointResult`), `Checkpoints` (`SlotGitCheckpoints`), `RestoreTo` (→ the status), `Rejoin` (`SlotGitRejoinResult`) and `DropBranch` (`SlotGitDropBranchResult`) — an executor that predates one refuses it and the caller goes on without; the binary pair's shapes (`SlotWriteBinaryFileArgs`, `SlotReadBinaryFileArgs`, `SlotReadBinaryFileResult`) and its one ceiling (`SLOT_BINARY_MAX_BYTES`, `SLOT_BINARY_MAX_BASE64_CHARS`); `SlotDatabaseInfo`, `SlotDatabaseQueryArgs` / `SlotDatabaseQueryResult`, `DATABASE_READ_LIMITS` (Info/Query inspect); the repair of a development workload's stores — `Repair` / `Reset` of one schema (`SlotDatabaseRepairArgs` / `SlotDatabaseRepairResult`, `SlotDatabaseResetArgs` / `SlotDatabaseResetResult`, `DATABASE_REPAIR_LIMITS`; the `app` tables kept in `DATABASE_KEPT_SCHEMA` first), `QueueRead` / `QueueClear` of the queue store by `QueueStoreScope` (`QUEUE_STORE_LIMITS`), and `slotDatabaseHelper` (`testSchemaOf`, `isTest`, `repairable`, `refusedBy` — whether a start failed on what the database holds) with `DATABASE_APP_SCHEMA` / `TEST_SCHEMA_PREFIX`; and the task's data change — `Change` (one DML statement, one transaction, idempotency key, row cap: `SlotDatabaseChangeArgs` / `SlotDatabaseChangeResult`, `DATABASE_CHANGE_LIMITS`), `Dump` / `Restore` of the app schema behind a fingerprint (`SlotDatabaseDump`, `SlotDatabaseDumpTable`, `SlotDatabaseDumpResult`, `SlotDatabaseRestoreArgs` / `SlotDatabaseRestoreResult`, `DATABASE_BACKUP_LIMITS`), failures as data (`SlotDatabaseError`), per-command `DATABASE_COMMAND_DEADLINES` / `DATABASE_COMMAND_TIMEOUTS`; the per-command deadlines and timeouts (`slotCommandHelper` — `commandDeadline`, `commandTimeout`, each taking a `SlotCommandScale { apps?, parts? }` that adds `APP_BUILD_DEADLINE_STEP` per extra app and `PART_BUILD_DEADLINE_STEP` per runnable part to a `Build`), the app scope `SlotShellArgs.app` and part scope `SlotShellArgs.part`, `SlotRuntimeCapability` / `SLOT_RUNTIME_CAPABILITIES`, `SlotRuntimeApp`, `SlotRuntimePart`, `TargetPaths.apps?` / `TargetAppPaths`, `SubProject`, `LAYOUTS` / `ROLE_DIRS` / `slotLayoutHelper.subprojectDirOf`, `WorkloadKind`, the target ports and process markers, `slotOriginHelper` (`slotOrigin` / `targetRedirectUrisForOrigin`); the check-job, test-stack and browser commands (`CheckJobStart`/`Status`/`Stop`, `TestStackUp`/`Status`/`Down`, `BrowserOpen`/`Act`/`Close`) and `SlotRuntimeCapability.Tests` / `.Browser` / `.Diagnostics`; the port plan (`targetPortsHelper`, `TargetPortPlan`, `TARGET_PORT_BLOCK`, `TARGET_PORT_MAX`, `TARGET_TEST_*_PORT` — part [verification](parts/verification.md)) |
| `./connect` | `ConnectTarget`, `ConnectLlm`, `ConnectHarness`, `ConnectExecutor`, `ConnectOpKind`, `ConnectProjectStatus`, `ConnectStoryStatus`, `ConnectPipelineState`, `ConnectWaitReason`, `ConnectProjectBranding` / `ConnectProjectBrandingSave` / `ConnectProjectBrandingFields` / `ConnectBrandingCredit` / `ConnectBrandingCreditBody`, the configuration contract (`ConnectScopeQuery`, `ConnectConfigScope`, `ConnectProjectConfig`, `ConnectConfigVariable`, `ConnectFrontendVariable`, `ConnectConfigValue`, `ConnectConfigSaveBody`, `CONNECT_CONFIG_*`), the organization's defaults (`ConnectOrganizationBranding(Save)`, `ConnectBrandingBackfill`), the planning-kit views (`PlanningKitView`, `ConnectKitDescribe`, `ConnectKitApplyBody`, `ConnectKitApplyResult` and their `*Schema`s), `ModelTier` + `modelTierHelper` (`tierOfRole`/`clampTier`), `ModelTask*`, `InquiryPayload` + `ConnectInquiryKind`, the session and domain-status views, the convert bodies (`ConnectConvertCreateBody`, `ConnectConvertStartBody`, `ConnectConvertProceedBody` + `ConnectConvertProceedUpdate`), `ConnectAgentLock`, the apps views (`ConnectAppsView`, `ConnectAppView`, `ConnectAreaView`, `connectAppsHelper` — `areasOf(map)`, `ConnectAppParams`, `ConnectAppRestartBody`, `CONNECT_APP_CAUSE_MAX`), `ConnectPaidGate` + `ConnectGateRef` + `ConnectEntrypointOptions`, the call collection (`CONNECT_CALL_HEADER`, `CONNECT_CALL_ACCEPT_MS`, `CONNECT_CALL_COLLECT_WAIT_SEC`, `CONNECT_CALL_LOST_MS`, `ConnectCallState`, `ConnectCallPending`, `ConnectCallResult`, `ConnectCallCollectParams` / `ConnectCallCollectQuery` and their `*Schema`s), the client editions (`ConnectClientKind`, `CONNECT_CLIENT_HEADER`, `CONNECT_CLIENT_VERSION_MAX` / `CONNECT_CLIENT_RAW_MAX`, `CONNECT_CLIENT_NO_INFERENCE`, `ConnectClient`, `ConnectClientView`, `connectClientHelper` — `format` / `parse` / `mayInfer`), the `Connect*` error family with `ConnectConfirmation` / `ConnectConfirmationAction`, `connectProtocols(opts)` and every `*Schema` behind them |
| `./convert` | `ConversionStage`/`Status`/`Decision` and the `conversionStageHelper` transitions (`stageAfter`/`decisionFor`/`canEnter`), `OriginKind`/`OriginShape`/`OriginState`, `StackId` + `STACK_FAMILY`, `ArchitectureCase`, `ConvertibilityVerdict`/`ConvertibilityReason`, the census classifiers (`censusHelper` — `fileClassOf`, `sizeClassOf`, `entropyClassOf`, `binaryByExtension`), the `docs/conversion/` paths, `CONVERTED_ORIGIN_DIR`, `SOURCE_LIST_EXCLUSIONS`, `CENSUS_SKIP_DIRS`, `RELOCATE_ALWAYS_KEEP`, the flow census and its consolidation (`OriginFlowEntry` — a census flow without proofs, `OriginFlowConsolidation(Schema)`, the settled `OriginWorkcardPlan`, `OriginFlowDisposition`, the CLOSED `PlatformFlow` — its two organization flows only through `TENANT_PLATFORM_FLOWS`), the origin's tenancy (`OriginTenancy`, `OriginTenant`, `OriginTenancyPart`, `OriginTenancyRecord`, the model-facing `OriginTenancyAnswer(Schema)`, `CONVERSION_TENANCY_FILE`), the whole-file summaries (`FileSummary` and its parts, the model-facing `FileSummaryAnswer` / `FileSummaryBatch(Schema)`, `CONVERSION_SUMMARY_DIR`, `CONVERSION_SUMMARY_ROOT`, `SummaryDocMeta`), the origin's own types (`OriginTypeSpec` and its `OriginTypeAttribute` / `OriginTypeRelation`, `OriginDefinition`, `OriginTypeRepresentation`, the definitions facts `OriginDefinitionFacts` — type, flow, container, card — with `OriginFieldSchema`, `OriginTypesRecord`, `OriginTypesDocMeta`, `originTypesHelper` (`recordOf`, `definitionsOf`, `entityOf`), `CONVERSION_TYPES_FILE`, `ORIGIN_DEFINITIONS_SECTION`), the estimator's `RolePlanEntry` (`perStory`, `perWindow`), and the model-answer schemas the conversion asks with |
| `./integrity` | `TargetLayout` + `TARGET_LAYOUTS`, `targetLayoutHelper` (`detectTargetLayout`, `isLegacyLayout`, `targetPackageName`), `targetIntegrityHelper` (`verifyTargetShape(files, tree?)`, `readPlan`, `collectTargetFiles`, `protectedFilesOf`, `buildOrderOf`, `formatIntegrityReport`), `TARGET_INTEGRITY_FILES`, `TARGET_PROTECTED_FILES`, `TARGET_LIBRARY_BUILD_SCRIPT`, `TargetIntegrityTree` / `TargetIntegrityPlan` / `TargetFileCollection`; the test tree (`TARGET_TEST_DIR`, `TargetTestKind`, `TARGET_TEST_TSCONFIG`, `TARGET_TEST_KIT_PACKAGE`, `TARGET_VERIFY_DIR`, `TARGET_DIAG_SCRIPT*`, `targetTestTreeHelper`, the rules `DiagScript` and `TestReference` — part [verification](parts/verification.md)) |
| `./intent` | `intent` (the six aliases), `makeIntentProtocols(opts?)`, `intentFlow` + `IntentFlowStep` + `INTENT_PAYLOAD_REF`, `IntentStashBodySchema` / `IntentPickupBodySchema`, the `INTENT_*` constants (`INTENT_IMPORT_PATH`, `INTENT_PRO_PATH`, `INTENT_IMPORT_KIND` included), `IntentDraft` / `IntentImportDraft`, `IntentExpired` (404) / `IntentThrottled` (429) |
| `./iam-console` | The owner console's IAM contract both doors share (the browser's `back.iam`, the connector's `connect.iam`): the route params (`IamProjectParams`, `IamProjectUserParams`, `IamOrganizationParams`, `IamMemberParams`, `IamGroupParams`), `IamScoped`, the bodies (`IamDefinitionUpdate`, `IamStaffSync`, `IamAssignGrant` / `IamRevokeGrant`, `IamGrantsQuery`, `IamProjectUserInvite` / `Update`, `IamOrganizationEdit`, `IamProjectMemberInvite` / `Update`, `IamGroupCreate` / `Edit`, `IamGroupMembersChange`), the answers (`IamListResponse` + `external`, `IamUsersResponse`, `IamPermissionsResponse` + `IamTenancy`, …, `IamStaffSyncResponse`), every `Iam*Schema` (with `IamScopedSchema`, `IamGroupRefSchema`), `IAM_REFUSED`, and the `@owlmeans/iam` vocabulary re-exported (`IamDefaultClass`, `IamGrantMode`, `IamGrantOrigin`, `IamRemovalPolicy`, `IAM_AREAS`, `IAM_MEMBERS_GROUP`, the record types). The refusal's CLASS (`IamRefused`, 409) is the platform's |
| `./legal` | `OWLMEANS_LEGAL_DATES`, `LegalDocumentDates`, `PendingLegalDocumentDates`, `LegalDocumentDateMetadata`, `LegalDocumentKey` — active dates and pending metadata for public legal sources and acceptance |

## Shared legal dates (`./legal`)

Import `OWLMEANS_LEGAL_DATES` from `@owlmeans/viable-common/legal` for legal-page builds and
platform consent configuration. This subpath has no runtime imports; it loads only the date table.
The package barrel also re-exports it. Never import another repository's sources by path.

`src/legal/consts.ts` owns active ISO `YYYY-MM-DD` effective/updated dates and pending entries with
`status: 'pending'`, `effective: null`, `updated: null`. `src/legal/types.ts` declares active and
pending shapes, their `LegalDocumentDateMetadata` union, and the complete `LegalDocumentKey` union.
A new document must add both a key and a table row;
`satisfies Record<LegalDocumentKey, LegalDocumentDateMetadata>` checks coverage.
Format dates in the consumer's locale, keeping policy text as placeholders rather than copied dates.

The Platform accepts `terms` and `platform-license` (combined subscription/billing), with privacy
disclosed separately; product-use rules live in Terms. `billing` and `product` preserve historical
acceptance dates as compatibility aliases. DPA (`data-processing-agreement`), subprocessor (`subprocessors`), company-notice
(`company-information`), acceptable-use (`acceptable-use`), refund (`refund-cancellation`) and
service-level (`service-level-agreement`) entries remain pending until coordinated release.
Render an explicit pending notice for a pending entry; never send null to a date formatter or
substitute a preparation date. Optional purposes carry independent wording revisions in the consuming
app, so editing privacy alone must not enlarge an existing grant. Legal-date activation is coordinated
with publication and the configured acceptance digest. Rebuild this package before the platform and
static-site consumers; both must receive the same table revision.

## The planning module

A Viable project, its work cards (user stories, specs, features, improvements, tasks) and the
documents behind them are `@owlmeans/planning` WORKCARDS. The planning packages own the record, transition, fold, stores and protocol tree
(`/planning`); this module owns what a Viable card IS — its type, flow, `fields`, slots and code.
A plugin registers `VIABLE_TYPE_SCHEMAS` and `VIABLE_FLOW_SCHEMAS`; nothing redeclares a type or a
flow locally.

### Types

| Type | Kind | Primary flow | Code | May hold |
|---|---|---|---|---|
| `viable:project` (`VIABLE_PROJECT_TYPE`) | project | `viable:project` | slug, unique in the organization, mutable (rename, host ladder) | every work type (`VIABLE_WORK_TYPES`) |
| `viable:user-story` (`VIABLE_USER_STORY_TYPE`) | card | `viable:user-story` (`VIABLE_WORK_FLOW`) | `US-` + 5 uppercase, unique in the project | — |
| `viable:spec-card` (`VIABLE_SPEC_CARD_TYPE`) | card | the work flow | `SPEC-` + 5 | `VIABLE_SPEC_CARD_MEMBERS`: feature, user story, improvement, task, spec-card (the board refuses a spec in a spec) |
| `viable:feature` (`VIABLE_FEATURE_TYPE`) | card | the work flow | `FEAT-` + 5 | `VIABLE_FEATURE_MEMBERS`: user story, improvement, task |
| `viable:improvement` (`VIABLE_IMPROVEMENT_TYPE`) / `viable:task` (`VIABLE_TASK_TYPE`) | card | the work flow | `IMP-` / `TASK-` + 5 | — |
| `viable:spec` (`VIABLE_SPEC_TYPE`) | specification | `viable:spec` (one status, `current`) | none | — |
| `viable:bug` / `viable:requirement` | card | `viable:user-story` | `BUG-` / `REQ-` | — |

**Work cards.** The five work types (`VIABLE_WORK_TYPES`; containers `VIABLE_CONTAINER_TYPES` = spec,
feature; leaves `VIABLE_LEAF_TYPES`) all run the one work flow — its id stays `viable:user-story`,
stored in every card's `flows` map, so `VIABLE_WORK_FLOW` is the same value — and carry ONE slot set
(`VIABLE_WORK_SLOTS`), so a retype never orphans a status or a document. Each lists the four others
in `retypes` (Viable's rules — planning-viable — say when). A member's primary parent stays its
project; its container is its SECOND `parents` entry (`viableWorkHelper.containerIdOf`); a leaf's
`parents.types` admit project, spec and feature, a feature's project and spec. `viable:spec-card` is
the spec CARD — `viable:spec` stays the type of every document.

The two RESERVED types are declared in full so their prefix and flow are decided once, and are
absent from the project type's `cardTypes`: nothing creates one until a feature adds it there. A
type always runs a flow — the planning executor has no status for a flowless card, so a document
runs the one-status `viable:spec` flow.

### The two flows

The work flow (id `viable:user-story`, every work type's) — the keys are wire contracts (the
`docs/stories/<code>.md` frontmatter, the connector's story-status mapping, the board columns, their
i18n keys, every e2e selector), and a key is never renamed.

A card is DESIGNED, then DEVELOPED, then TESTED:

| Status | Intrinsic | Tone | Lane |
|---|---|---|---|
| `planned` (initial) | planned | blue | Planned |
| `in-design` | in-progress | violet | In design |
| `design-failed` | **planned** | red | In design (its reason in `fields.warning`) |
| `designed` | **planned** | cyan | Designed |
| `in-progress` | in-progress | yellow | In progress |
| `fixing-gaps` | in-progress | yellow | In progress (a Fix gaps run works on the card) |
| `developed` | **planned** | teal | Developed — "Waiting for tests" (built, no agent works on it) |
| `in-testing` | in-progress | teal | Testing, and nothing else is there (`fields.testFrom`: where the test run returns) |
| `completed` | closed | green | Completed |
| `gaps` | **planned** | orange | Gaps (the `gaps` document holds them) |
| `failed` | **planned** | red | Failed (its design kept) |

| Transition | From → to |
|---|---|
| `start` | `planned`, `design-failed` → `in-design` (design, then develop); `designed`, `failed`, `gaps` → `in-progress` (develop) |
| `start-design` | `failed`, `designed`, `gaps` → `in-design`, then on into development |
| `design` | `planned`, `design-failed`, `designed`, `failed`, `gaps` → `in-design` (design only) |
| `finish-design` / `develop` / `fail-design` | `in-design` → `designed` / `in-progress` / `design-failed` |
| `complete` | `in-progress`, `in-testing`, `developed` → `completed`; `fixing-gaps` → `completed` (its run's word, never offered to a person) |
| `fail` | `in-progress`, `fixing-gaps` → `failed` |
| `rebuild` | `completed`, `gaps` → `in-progress` (an undelivered member built again by its container) |
| `start` (developed) / `test` | `developed` → `in-testing` (a person's tests, phase `auto`) / `in-progress`, `fixing-gaps` → `in-testing` (the run's own hand-over) |
| `write-tests` / `run-tests` / `explore` | `developed`, `completed`, `gaps` → `in-testing` (`VIABLE_TEST_PHASE_OF`: author / run / explore — `ViableTestPhase`) |
| `finish-tests` / `park` | `in-testing` → `developed` (no verdict), and `in-progress`, `fixing-gaps` → `developed` for a run that passed with its browser tests left for later ("Develop only") / `in-progress`, `fixing-gaps`, `in-testing`, `developed` → `gaps` |
| `restore` / `accept` | `gaps` → `fixing-gaps` (Fix gaps) / `gaps` → `completed` |
| `reset` | `design-failed`, `failed`, `completed`, `developed`, `gaps` → `planned`; a run's stop: `in-progress` → `designed`, `fixing-gaps` → `gaps`, `in-testing` → `developed`; `planned` → `planned` (the legacy no-op) |
| `replan` | `*` → `planned` |

One name may carry several rules; the rule naming the current status wins (`statusHelper.ruleOf`), so
`start` means "go on" wherever the card stands. `designed`, `design-failed` and `failed` are
intrinsically planned: work still to start, so "done" is the closed count and a reader that picks the next
action by intrinsic state (a connector's `run_card`) reads a designed card as work to start. `reset` has no
`'*'` rule: a designed card and one in design never go back to planned through it — only `replan`
(reinitialization; which channel may make each move is planning-viable's) does. `viableWorkHelper` reads the
statuses (`isRunning` — `in-design`, `in-progress`, `fixing-gaps`, `in-testing`; `isDesignStage`; `isTestStage` — `developed`,
`in-testing`; `isFailed` — `failed`, `design-failed`, `gaps`; `needsDesign(status, hasDesign)`; `isDeletable`,
`isSelectable`, `isTextEditable` — planned, design-failed, designed, failed, gaps; `isRetypable` — `planned`,
`design-failed`, `failed`; each read off one table exhaustive over the statuses). `workVerificationHelper` (`planning/verification.ts`) reads the verification
fields: a project's `fields.verification.e2e` default (`defaultOf`, else `VIABLE_E2E_DEFAULT` = true), a card's
`fields.e2e` (`e2eOf`) and `fields.testFrom` (`testFromOf(status)`, `recordedTestFromOf`), a test start's
phase (`phaseOf`), and the card's counters: `tallyOf(acceptance?, gaps?)` → `ViableWorkTally` (`criteria` — every
criterion of every flow but those induced from a person's gap (`criterion.gap`), `passing` — those met, `CRITERION_MET_STATUSES`: passing or waived, `gaps` — the open
ones, `questions` — those of them that ask the person, absent when none), which a run's terminal writes as the optional, nullable `fields.tally` of every work type, and
`recordedTallyOf(card)` — the stored tally, `undefined` when absent or malformed (a reader then shows nothing).
A project card's `fields.creationMode` (`CreationMode`, optional and nullable) is the person's choice of
`creationModeHelper` (absent = `inForce`'s default). Pinned by `planning.spec.ts`, `work-flow.spec.ts`,
`flow-verify.spec.ts` and `work-tally.spec.ts`.

Project flow: `draft` (initial; planned, blue), `confirmed` (in-progress, yellow), `active`
(in-progress, green), `archived` (closed, neutral); `confirm` (`draft → confirmed`), `activate`
(`confirmed → active`), `archive` (`* → archived`), `reopen` (`archived → active`). A create lands
at `draft`, confirming the brief is `confirm`, the end of an initialization is `activate`. A
reinitialization and a failed initialization are facts of the SLOT, not transitions; destroying a
project is a `delete` plus the platform's cascade, never `archive`.

Every status carries a `tone` (`ViableTone`): a board draws its columns and palette from the flow,
never from a local table. The work flow's board lanes are `ViableWorkLane` (`VIABLE_WORK_LANE_OF`, exhaustive
over `ViableWorkcardStatus`, so a status added to the flow does not compile until it has a lane; one per status but
`design-failed`, drawn in In design, and `fixing-gaps`, drawn in In progress;
`VIABLE_WORK_LANES` in board order); `workLaneHelper.laneOf(status)` / `lanesOf(flow)` answer them — a lane
key is a wire value (`card-column-<lane>`, its i18n key), and another flow's status is its own lane.

### Where each fact lives on a card

Generic code reads only the card's top level; what is Viable's lives under `fields`, validated by
`ViableProjectFieldsSchema` / `ViableWorkcardFieldsSchema`. The left column is the name a fact keeps on
the wire and in target files — a parent agent's vocabulary, which never changes.

| Fact | On the card |
|---|---|
| project `id` / story `id` | `id` (a card id) |
| project `alias` / `name` / `description` | `code` / `title` / `description` |
| project `specification` / `vision` / `designSystem` | specification bodies, categories `specification` / `vision` / `design-system` |
| project `formerAliases`, `language`, `blueprint`, `blueprintCase`, `gameKind`, `workKind`, `botPlatforms`, `botKit`, `caseQuote`, `target`, `origin`, `connectLlmMode`, `workMode` | `fields.*` |
| what single apps are built under | `fields.appBlueprints` of the project and of every work type but a task — `AppBlueprintsEntry[]` |
| the landing-gate decision | project `fields.landing` — `{ story: code \| null, at }` |
| the tenancy decision | project `fields.tenancy` — `ViableTenancyDecision` `{ operators, users, quotes?, by: 'model' \| 'owner', at, origin? }`; `origin` (`OriginTenancyFacts { label, keys, people }`, words ≤ 64, lists ≤ 8) only on a conversion whose origin kept tenants |
| story narrative (`story`) / `code` / `status` | `title` / `code` / `status` (same strings) |
| the text a person typed for a card, verbatim | `description` (the viable plugin keeps it; `title` is the formatted reading) |
| story `projectId` | `parent` |
| story position in the flow | `order` — a double; a connective story sits between two flow steps (`3.5`) |
| story `area`, `primary`, `actor`, `warning`, `kind`, `landing` | `fields.*` |
| who decided a work card's type / why / the codes a retype took | every work type's `fields.typeBy` (`ViableTypeBy`: `person` — respected until the text changes — or `model`; `auto` is a create's MARKER, never a stored decision: the person left the type to the type check, which a connector create otherwise skips — the format rule files it `model`) / `fields.typeReason` (the type check's reason for its retype, ≤ `VIABLE_TYPE_REASON_MAX`; a person's retype clears it) / `fields.formerCodes` (oldest first, ≤ `MAX_FORMER_CODES`) |
| a spec's `warning`, `origin` (`ViableSpecOrigin`) · a feature's `area` (its role), `actor`, `warning`, `kind` · an improvement's `area`, `areas`, `warning`, `kind` · a task's `warning` | `fields.*` (`ViableSpecCardFieldsSchema`, `ViableFeatureFieldsSchema`, `ViableImprovementFieldsSchema`, `ViableTaskFieldsSchema`; `viableWorkHelper.fieldsFor(type, fields)` fits fields to a type) |
| the confirm's choice: preview only or the first spec implemented | project `fields.initScope` (`ViableInitScope`: `preview` \| `implement`), written by the confirm transit's own `changes` from the request's `ViableImplementChoice` (`preview` \| `spec`); absent is the preview |
| a card's design (a container's: its run design) / the scaffold plan | specification `design` under the work card / `scaffold` under the PROJECT card |
| the stated requirements | specification `requirements` — every one with its card codes under the PROJECT card, a card's slice under the work card |

`area` and `primary` are required in `ViableWorkcardFieldsSchema`; a create without an area still
validates, because validation runs after the planning middlewares and the viable plugin fills the
area of a narrative a person wrote. `viableCardHelper.workcardFieldsOf` answers an absent area as `guest` and an
absent flag as `false`.

### The landing gate on the cards

The landing gate is the key end-user story a guest starts on the landing page and continues on its
full-scale screen after signing in (`/target-areas`). Two fields record it:

- project `fields.landing` is the DECISION, in three states: absent — never decided;
  `{ story: null, at }` — decided, no gate; `{ story: <code>, at }` — that story. A failed decision
  is never written, since `null` would read as a decided "none" that nothing asks again. `at`
  carries no `format` because the planning registry compiles without ajv-formats.
- story `fields.landing: true` marks the chosen card — at most one per project — and is what design
  and development key on. `viableCardHelper.workcardWriteInputOf` copies it into `WorkcardWriteInput.landing` only when
  set, so `WorkcardMeta.landing` appears only in that story's `docs/stories/<code>.md`; like `primary`
  it is the CARD's and is never passed in `WorkcardWriteContent`.

`landingSentenceHelper.withLandingSentence` appends `LANDING_USER_STORY_SENTENCE` to the chosen narrative — a note for people
reading the board, never the authority. It is idempotent (`.hasLandingSentence`,
whitespace-insensitive), joins with one space, and never pushes a title past `TITLE_MAX`: a
narrative with no room is returned uncut. Both take an optional `sentence` — the landing sentence in the
project's language (translated by the platform); `hasLandingSentence` then finds either one.

### The tenancy decision on the card

`ProjectTenancy` is two independent flags: `operators` (the back office's staff split into tenant
organizations) and `users` (end users distributed across tenant organizations). An organization is
an IAM-managed tenant, never a table the target keeps; both flags off is a single-organization
application, the project owner's, that every person acts in.

- project `fields.tenancy` (`ViableTenancyDecision`): ABSENT means never decided and reads as
  single-organization; a recorded one always carries BOTH flags, `by` (`'model'` inferred,
  `'owner'` set) and `at`, and may carry `quotes` — the requester's own sentences, verbatim, each
  at most `TENANCY_QUOTE_MAX` (1024) characters. A partial decision, another decider or a stray key
  is refused.
- It reaches a run only through `StackRef.tenancy`, and only when a flag is on; resolution
  alone writes it into `experience.tenancy` — never a stack or a blueprint table. Read it through
  `tenancyHelper.tenancyOf(blueprint)`: `NO_TENANCY` (frozen, both off) for no stack, layer, key or an
  unreadable value — only a literal `true` turns a flag on.
- `tenancyHelper.tenantedArea(area, tenancy)` — `user` follows `users`, `operator` follows `operators`; `guest`
  and `admin` (the project owner, above every tenant) are never tenanted.
- Classification, the access policy, per-record kinds and the IAM client config live in
  `@owlmeans/viable` (`/target-tenancy`).

### Binary slot files

`SlotFileCommand.WriteBinaryFile` takes `{ filePath, base64 }` and answers `{}`;
`SlotFileCommand.ReadBinaryFile` takes `{ filePath }` and answers `{ base64, size }` BARE (never
`{ result }`). They carry image bytes, atomic manifests and placed materials through the signed
file-command transport; text reads and writes are not a binary transport. Every executor (the
publisher, the connector's local executor, the library's local helper) confines the path, writes
strict padded base64 beside and renames over, and reads a REGULAR file only — a symlink that
resolves out of the tree is a sandbox escape. One ceiling for both directions:
`SLOT_BINARY_MAX_BYTES` (12 MiB; `SLOT_BINARY_MAX_BASE64_CHARS` = 16 MiB of characters), so
whatever was written can be read back. `ReadBinaryFile` states its deadline (`FILE_COMMAND_DEADLINES`,
30 s) and its caller bound (`FILE_COMMAND_TIMEOUTS`, 70 s). `@owlmeans/file-streams`' workload
source reads through it.

### Slots, codes, relationships

| Card | Category | Format | Rule |
|---|---|---|---|
| project | `specification` | markdown | required |
| project | `vision`, `design-system` | markdown | |
| project | `scaffold` | json | revisioned, keeps `VIABLE_DESIGN_REVISIONS_KEPT` (3), body is a `ScaffoldPlan` |
| project | `requirements` | json | revisioned, keeps 3, body is a `RequirementsDocument` at `REQUIREMENTS_VERSION` |
| every work card | `design` | json | revisioned, keeps 3, body is a `WorkcardDesign` at `WORKCARD_DESIGN_VERSION` (a container's holds its run design) — the PUBLISHED design a person reads and edits; a run publishes to it only on success |
| every work card | `run-design` | json | revisioned, keeps 3, a `WorkcardDesign` — the platform-only WORKING copy a run writes; never a person's |
| every work card | `summary` | json | revisioned, keeps 3, body is a container's `ContainerSummary` at `CONTAINER_SUMMARY_VERSION` (`ContainerSummarySchema`); a person rewords only `integration[].text` |
| every work card | `requirements` | json | as on the project; the card's slice plus its own `S…` items |
| every work card | `plan` | json | revisioned, keeps 3, body is a `WorkPlan` at `WORK_PLAN_VERSION` (`WorkPlanSchema`) |
| every work card | `operations` | json | revisioned, keeps 3, body is a task's `TaskOperations` at `TASK_OPERATIONS_VERSION` — names, statuses, counts, backup ids; no field a value could travel in |
| every work card | `proposals` | json | revisioned, keeps 3, body is `WorkProposals` at `WORK_PROPOSALS_VERSION` — a feature's focus split, a spec's derived members; a person changes only an item's `status` |
| every work card | `acceptance`, `gaps`, `test-report`, `run-report`, `attempts` | json | revisioned, keeps 3, each at its own `*_VERSION`: what a card must make true, what it does not do yet, what its last runs said, what was tried (parts [work-documents](parts/work-documents.md), [gaps-and-outcome](parts/gaps-and-outcome.md)) |
| every work card | `sub-spec` (one per app, by `ref`), `specification` | markdown | revisioned, keeps 3; a monolithic spec's own text and its per-app parts |
| project | `ledger`, `creation-plan` | json | revisioned, keeps 3 (part [creation-ledger](parts/creation-ledger.md)) |

**A gap's id is given once** (`gapIdHelper`, `src/gaps/ids.ts`): `CardGapsDocument.issued` is the highest `G<n>` ever given;
`nextId` numbers past it, `carry` keeps it over a removal, `removable` says which gap a person may take off (a fixed one).

**The work exchange shapes** (`src/work/`): `WorkPlan` (`members`, `steps` and `helpers` — the engine's
step catalogue keys —, `targets { unit, part, path?, change }`, `rationale`, `decisions`, `notes`,
`outcomes` by `WorkOutcome`; the decisions its design records for the development — `batching`, `ownScope`,
`covered`, `noOwn`, `combined`, `passUnits`, each batch's `units`, `designs` (`WorkPlanDesignOutcome` per member:
`WorkDesignOutcome` `designed` | `dropped` + `reason`, `built`) and a task design's `answers`; the build's
`slices` (`WorkPlanSlice`: card, flow, app, area, deps, criteria, reason, outcome) and `reworks` (`at`, `stage`, `reason`)
— all additive under `WORK_PLAN_VERSION`), `ContainerSummary { version, children: [{ code, type, title, summary }],
integration: [{ id, text, codes, met?, note? }], revisedAt? }` (a container's overview: written at design,
refreshed by development's alignment, which marks each requirement met or unmet), `TaskOperation`
(`TaskOperationKind`, `TaskOperationStatus`) /
`TaskOperations` / `TaskReport`, `WorkProposal` (`WorkProposalKind`, `WorkProposalStatus`) /
`WorkProposals`, `SpecGrouping { specs: [{ title, summary, cards, features: [{ title, area, capability,
cards }] }] }` (every coherent spec kept — `SPEC_GROUPING_MAX` stays exported, deprecated and applied nowhere), `LooseCardAssignment { placements: [{ card, container | null, order, reason? }], newSpec? }`
(Run all), `TriageResult { kind: TriageKind (question, fix, card), cards?, runNow, reason }` (`runNow` is the
model's reading; the engine settles it against the request's explicit start words), `TypeFitAnswer { type?,
typeReason? }`. Types and the four document schemas live here; the model-answer schemas of the steps
that produce them are the engine's.

The co-located `*.spec.md` / `*.ux.md` / `*.ui.md` files of a target are FILES, never slots — that
prose lives in the `design` payload — so no type declares a `ux` or `ui` slot.

A card CODE (`US-XXXXX`, `SPEC-XXXXX`, …) is the target's vocabulary: every file, registry entry and
widget stamp names the code, and a card id never reaches a target file — `viableCardHelper.workcardWriteInputOf` refuses a card
with no code (`ProjectWorkcardMissconfigured('no-code')`). A project's code is its alias, minted by
the platform's name ladder; the slug policy only guards uniqueness.

`follows`, `shares-widget` and `shares-screen` run between work cards (any work type, `single`).
Only `follows` is WRITTEN: a connective or an anchored requested user story follows the flow story it
was anchored after, created in
the same transition from `MergedUserStoryDraft.after` (the clamped 1-based position, filled by
`connectingUserStoryHelper.mergeConnectingUserStories` and `requirementsHelper.mergeRequested` alone).
The `shares-*` types are declared only — the `scaffold` specification is their single authority.

### The write channel

`ViableChannel` (`web`, `connect`, `agent`, `pipeline`) is what a planning write carries on
`PlanningScope.channel` and records on `actor.channel`. It is never read from the wire: the API
services derive `connect` from an access-token request and `web` from everything else; the agent's
own writes are `agent` or `pipeline`. Four rules ask `viableCardHelper.isUserChannel`:

- the balance refusal — `ConnectOutOfCredits` for `connect`, `AgentOutOfTokens` otherwise;
- re-formatting a narrative through the analyst — `web`/`connect` only;
- extracting a card's own requirements — a committed card create or title update by `web`/`connect`;
- the develop trigger — only a committed `start` written by `web`/`connect`, never the `start` a
  conversion or free flight writes for itself.

### Stated requirements

The requester's prompt is split into explicit requirements, each quoted verbatim: `R1`, `R2`, … from
the prompt (`RequirementSource.Prompt`), `S1`, … from a card text a person typed (`Story`), `M1`, … from a
work card's attached files, quoted from their transcripts (`Material`); every id matches
`REQUIREMENT_ID_PATTERN` (`^[RSM][0-9]+$`, also a work proposal's `requirements`). A
`StatedRequirement` carries a `kind` (`story` — a kind of user does something; `rule` — how something
must work, be stored, look or behave; `platform` — the platform provides it; `unsupported` — a stack
the platform replaces, `note` says what it does instead), a testable `statement`, and up to four
`parts` (`RequirementPart`: `tech`, `ba`, `ux`, `ui` — what each level must do), `packages`
(`{ name, side: SubProject }`), `alsoQuoted?` (the requester's other verbatim places for the same ask,
kept when a duplicate is merged into the item) and, on the project document only, `stories` — the card
codes it applies to. A `RequirementsDocument` carries `decisions?` — what was decided about a
requirement that will not be built as stated (part [creation-ledger](parts/creation-ledger.md)).

**Nothing a requester stated is cut.** A long text is read in chunks of `REQUIREMENTS_CHUNK_CHARS` (6,000,
by paragraph or list item, each repeating the paragraph before it), never truncated; a story with more than
`STORY_REQUIREMENTS_SOFT_MAX` (6) requirements gets a split PROPOSAL, keeping every requirement until the
person accepts it; from `REQUIREMENTS_REVIEW_THRESHOLD` (80) stated `story` and `rule` requirements the
approval gate advises splitting the project, never refuses. `REQUIREMENTS_CAP` and `USER_STORY_SPLIT_CAP`
stay exported, deprecated and applied nowhere.

- A story no main-flow step covers is `UserStoryKind.Requested` — never primary, never a landing
  candidate; `requirementsHelper.mergeRequested(merged, requested, { cap? })` places
  `RequestedUserStoryDraft`s after the last entry of their anchor flow story (unanchored at the end,
  deduplicated by text) and keeps at most `cap` of them, in input order — default
  `REQUESTED_USER_STORY_CAP` (12); a caller that files every requested story passes
  `{ cap: Number.POSITIVE_INFINITY }`.
- `requirementsHelper.reconcileIds(previous, incoming, { reserved? })` → `{ items, withdrawn }` keeps an
  id naming the same ask on every run (a structure-step advice round re-extracts): an incoming item
  whose quote or `alsoQuoted` matches a previous one's exactly (case and whitespace collapsed, same
  prefix, each previous item once) keeps its id; only then does an unmatched item fall back to span
  containment — one quote inside the other as WHOLE words, edge punctuation ignored, same prefix, a
  previous item nothing else kept, the shorter at least `REQUIREMENT_RECONCILE_MIN_SHARE` (⅓) of the
  longer, decided over every pair at once, the largest share first (then the earlier incoming, then the
  earlier previous) — a fragment never takes the id of the passage it was cut from. Every other item gets
  the next number of its prefix past every previous, reserved and kept id; previous ids nothing matched
  are `withdrawn` (recorded as a `withdrawn` decision and passed back as `reserved`, never reused).
- `requirementsHelper` is pure and byte-stable (code-unit order, no clock): `compareIds` (`R` before
  `S` before `M`, numeric), `partsOf`, `card(items, parts)` (the model-facing markdown, one `##` per
  requested part, `''` when no item carries one) and `card(items, { emphasis })` (EVERY requirement with
  every part, the emphasised parts tagged `(this step)` — a part is emphasis, never a filter; `''` only
  for no items), both with every `@owlmeans/` scope stripped so a package-detection plugin never fires
  on them, `specificationSections` (sections
  5–9 of the specification, titles `REQUIREMENTS_SECTION_*`, lines marked `**R<n>**`; `idsInSpecification` reads `R`, `S` and `M` markers),
  `idsInSpecification` / `retained` (a confirmed specification keeps only the items whose marker a
  person left in it), `sliceFor`, `frontmatterOf` (`WorkcardMeta.requirements`, ids per part),
  `requirementsFile` (the target's `REQUIREMENTS_FILE`, `docs/requirements.md`), `digest`, and
  `mergeItems(kept, incoming)` — one card's items from two writers (an accepted focus proposal's move, the
  review's own quotes): `kept` unchanged, an incoming repeat (same source and quote, blueprint and space
  collapsed) dropped, a taken `S` or `M` id (the card's own) renumbered past the highest of its prefix, a taken
  `R` id dropped; sorted by id.
- A design carries its card's `requirements` and records `provenance.requirementsHash` (the
  `digest`) and `provenance.blueprintsHash` (what the card's apps were built under, `appBlueprintsHelper.hashOf`; absent
  reads as `''`, the project's blueprint alone); `designStaleness` answers `Narrative` when the hash moved (absent reads as `''`), checked
  right after the narrative itself. `emptyWorkcardDesign` adds neither key. A development's `prepare` reads
  `DesignStaleness` (`Version` refuses; `Narrative` — text or requirements changed — and `Project`/`Tree` warn).
- A design a development aligned carries `learned?: WorkcardLearnedFact[]` (`{ kind: WorkcardLearnedKind —
  deferred, retried, undelivered, smoke, conformance, package, deviation; text; piece?; at? }`, at most
  `WORKCARD_LEARNED_MAX`), appended oldest first — additive under `WORKCARD_DESIGN_VERSION`.
- A design carries `flow?: FlowContract` (each main-flow step's seams and the criteria it proves) and a
  shared type `attributes?` (what the story adds to it) — both additive under `WORKCARD_DESIGN_VERSION`,
  part [work-documents](parts/work-documents.md).
- A RUN design (a container's members built in one combined pass) carries `units?: WorkcardDesignUnit[]` —
  each member's `code`, `cardId`, `narrative`, `area`, `areas?`, `reserved`, `interaction?`, `requirements?`,
  `transitions?`, `landing?` and `dropped?` (why the run dropped it) — and every piece kind (screen,
  component, type, resource, model, api, store, job, agent) `units?: string[]`, the members it serves,
  owner first. Both are additive under `WORKCARD_DESIGN_VERSION` and absent on every one-card design,
  including a member's own slice; the schema refuses a unit without its required keys or with another.

### Card helpers and the design port

`viableCardHelper.isViableProject` / `.isViableWorkcard` check kind AND type. `viableSpecHelper.projectBriefOf(project, specs)` assembles
the `AgentProject` brief (highest revision per part, `''` for an unwritten part, `alias` from the
code). `viableCardHelper.userStoryOf(card, design?)` builds the coders' aggregate — the card wins on narrative,
code, area and actor, the design supplies entities and screens; `workcardDesignHelper.userStoryOfDesign(design)` is the
design-only reading. `workcardDesignHelper.validateEdit(before, after, { apps?, built? })` judges a person's
design edit → `{ problems, texts }`: the whole design is editable while it stays schema-valid at the same
`version` and `code`, no path is duplicated, a built card's (`built`) paths are never renamed and every
reference (component, screen, entity, area, app — `apps` the project's map) resolves; `texts` is what changed,
for moderation (planning-viable's artifact guard refuses with the first problem).
`viableCardHelper.workcardDraftOf(card)` feeds the analysis prompts and moderation.
`ExecutionState.projectCard` and `TaskExecutionState.card` carry the cards as plain data.

### How a run works: `WorkMode`

`WorkMode` (`linear` — the fixed recipe, each helper one model call;
`hybrid` — every pipeline step a mini agent) is carried two ways, both optional, absent meaning hybrid:

- project `fields.workMode` — the owner's pin (`enum: [...Object.values(WorkMode), null]`, nullable);
  absent or `null` inherits the environment's default. It is written as a card field through the
  ordinary planning update; no connector route has a field of its own for it.
- `ExecutionState.work?: WorkPolicy { mode }` — STATE, not a collaborator: it rides every snapshot and
  reaches every derived execution through the spread, so a resumed run keeps the mode it started in.
  The platform resolves it once per run; `@owlmeans/viable` only reads it.

`WorkcardDesignPort` is addressed by CARD id — `current(cardId)` and
`put(cardId, design, { runId?, cause? })` answering the revision. The port picks the slot (`design`
for a work card, `scaffold` for the project) and answers `null` for a stored design of another
version; the code inside a design never addresses a record.

## A schema here is written for the reader that will refuse it

**Model-answer schemas** — the shape of a model's single JSON object — are annotated
`JSONSchemaType<T>` (checked, not cast), because the answer is parsed straight back into that type.

**Record-element schemas** — what the platform stores and puts on the wire — are hand-written and
cast, because they are re-applied as a Mongo `$jsonSchema`, stricter than Ajv: no `Record<>` maps,
no `integer` (a stored number is a double), dates as ISO strings.

Three rules hold for both; `tests/convert.spec.ts` walks the PACKAGE barrel for each:

- **`nullable: true` always carries its `type`.** Ajv refuses `nullable` alone, and a schema that
  fails to compile takes down whatever compiled it (route registration, collection validator).
- **A nullable ENUM lists `null` among its values**: `enum: [...Object.values(X), null]`. Written
  apart, the type check admits `null` and the enum refuses it, so the field can only be omitted.
  Both kinds of caller send `null`: a provider's structured output for an unset optional, and a
  wire body where `null` MEANS something (`llmMode` — "inherit the profile's setting").
- **`items` is never an array.** A draft-04 tuple is refused by providers and collection validators.

**A NAME a model answers is English in ASCII.** Every schema field whose value code is built from — the
scaffold plan's sections, screens and gate field keys, the UX screen and component lists, the interaction
plan's entity, owner, host and keys, the runtime decision's job, queue and agent names — appends
`ENGLISH_NAME_NOTE` (`dev/consts.ts`) to its description: only `A-Z a-z 0-9` and the field's separators,
translated from the person's language, never transliterated. A field a person reads (a label, a title, a
description) says it is written in the product's language. `@owlmeans/viable` checks the names and
regenerates an answer that breaks it. The name registry's `RegistryAllocation` carries the labels beside
the names: `label` (what a person reads for the allocation) and `sectionLabel` (its section's) — `section`
itself is a name.

**A model-answer property is never NAMED like a schema keyword** (`required`, `default`, `format`,
`minimum`, …): a provider strips such a property from what the model is shown, so it can never be
answered. `@owlmeans/viable`'s `tests/utils/model-schema.test.ts` walks every schema this package
exports. Name the field for its meaning and keep the stored type separate: the stored
`FileSummaryField` says `required` / `default`, its model twin `FileSummaryAnswerField` says
`mandatory` / `defaultValue`, and the converter maps one onto the other. A shape that is both stored
and answered takes the safe name everywhere: `WorkcardDesignTypeAttribute.mandatory`, never `required`.

**A schema that validates a STORED document only grows optional.** `ScaffoldPlanSchema` is both a
model-answer schema and the `scaffold` slot's validator, so an older plan must still pass when
carried into a new revision: every added field is optional in the type and `nullable` in the
schema, and a count the model should respect lives in the `description` and is clamped in code,
never as `minItems`/`maxItems`. The descriptions are what the planning model reads; `gate.target`
is filled by code and described as such.

**One reading of the landing page.** What a guest home draws is decided by the pure
`landingPlanHelper` beside the schema, never re-derived by a consumer: `landingBandsOf` (the bands, in `LANDING_BAND_ORDER`,
one presence rule each), `landingMenuOf` (the header menu: present bands only, page order, capped,
padded to `LANDING_MENU.min`) and `homeSlotsOf` (the buttons a home link can attach to; a gate with
fields removes `LANDING_GATE_SLOTS`). The optional bands (`useCases`, `differentiator`, `approach`,
`about`) each carry a `basis` copied word for word from a source and checked downstream;
`testimonials` is optional; `links` absent/`null` means undecided, `[]` decided none.
`linksDecided` (optional, nullable, strings) lists the story codes whose links were decided at
DEVELOPMENT time — a decision of no control included; absent on a plan whose links the planner
decided. It is written by code only, so `ScaffoldPlanAnswerSchema` leaves it out of what the model
is offered while the stored `ScaffoldPlanSchema` validates it. The answer schema REQUIRES each
story's `interaction` key but lets it be `null` — only for a story over records the platform's IAM
owns (organizations, members, invitations, roles, access), which have no domain entity; a story
without the key is refused. The stored plan carries no key for such a story.

**A field that crosses a version skew carries no `enum`.** Users run `viable-mcp` from a moving
`npx` range against a separately deployed platform, so `ConnectCapabilitiesSchema.executors.items`
is a bare string: a newer executor kind is an unused capability on an older platform, never a
refused session. Apply this to what a newer connector may send an older platform and nowhere else.

## One immutable protocol tree, bound in each runtime

`connectProtocols(opts)` is the connector's whole immutable HTTP tree — aliases, paths, methods,
contracts, parents. The platform and the SDK bind their own materializations of it; only the
DEPLOYMENT's parts are injected (`ConnectEntrypointOptions`): the guard alias, the ownership `gate`,
the `accountGate` and the `paid` map — `Partial<Record<ConnectPaidGate, ConnectGateRef>>`, the gate
of each kind of spend (`LocalLlm`, `Whitelabel`, `CustomDomain`, `ProductionStandalone`,
`PublishedSites`). A route declares its KIND (`paidGate(kind)` inside the factory); the deployment
names the gate service and parameters, so a connector route carries exactly its browser twin's gate.
`localLlm` is the deprecated alias of `paid[LocalLlm]`, read only when the map names none. Two roots:
`base` (`/connect` unless `path` says otherwise, the ownership gate) and `account.base`
(`<path>/account`, the account gate) — a root of its own, never a child of `base`, because
`getGates()` keeps one gate per service and the two ownership gates share one. `connect` (aliases)
and `connectRef` (typed references) name the same set, the two bases aside:

| Branch | Routes |
|---|---|
| `account` | `base` — the organization's and the person's own records, the account gate inherited; `branding.get` GET / `.save` POST `/branding` (`ConnectOrganizationBranding { organizationName, copyright }`, the save a PATCH `ConnectOrganizationBrandingSave`), `branding.backfill` POST `/branding/backfill` → `ConnectBrandingBackfill { projects }`; `llm.get` GET / `llm.set` POST `/llm` (`ConnectLlmBody` → `ConnectProfileSettingsView { llmMode, canUseLocal }`, the set the `LocalLlm` paid gate); `tokens.list` GET `/access-tokens` → `ConnectAccessTokenList` (`ConnectAccessToken` — no secret, no hash, no owner ids, `oauth`), `tokens.revoke` POST `/access-tokens/:id/revoke` (`ConnectAccessTokenParams` ≤ `CONNECT_TOKEN_ID_MAX`) → `ConnectAccessTokenRevoked` — NO create, and never under `/tokens`; `privacy.status` GET `/privacy` → `ConnectPrivacyChoices { pending, items: ConnectPrivacyChoice[] }` (`granted` = the SAVED answer), `privacy.withdraw` POST `/privacy/withdraw` (`ConnectPrivacyWithdrawBody { keys }`, 1–`CONNECT_PRIVACY_KEYS_MAX` unique keys ≤ `CONNECT_PRIVACY_KEY_MAX`, no field a grant could travel in) — NO grant or terms; `intent.pickup` POST `/intent/pickup` (`ConnectIntentPickupBody { ref }`, the guest pickup's ref shape) → `ConnectIntentPickup { prompt }`; `iam.users` GET `/iam/users` → `IamUsersResponse` — every end user of every app the organization owns, read-only; `notifications` GET `/notifications` (`ConnectFeedQuery`) → `ConnectFeedPage` — the organization's notices |
| `session` | `open` POST `/session`, `openDelegated` POST `/session/delegated`, `close` POST `/session/:sessionId/close` |
| `op` | `pull` GET `/session/:sessionId/ops` (the long poll), `submit` POST `/session/:sessionId/ops/:opId` |
| `project` | `stop` POST `/project/:id/stop` (`AgentStopArgs`) → `ConnectAgentLock`, `steer` POST `/project/:id/steer` (`AgentSteerArgs`) → `AgentSteerResult`, `batch.start` POST / `batch.get` GET `/project/:id/batch` (`WorkcardBatchStartArgs` → `WorkcardBatchView`; the get `WorkcardBatchView \| null`), `batch.cancel` POST `/project/:id/batch/cancel` → `WorkcardBatchView` — ownership only, no paid kind, never under a story path; `create` POST / `list` GET `/project`, `createWithReferences` POST `/project/with-references` (the create body; the platform reads the prompt's links and research requests), `createWithChoice` POST `/project/with-choice` (`ConnectCreateWithChoiceBody` — the create body + `CatalogueChoice` + `reviewStructure?` (stop at the structure step) + `materials?` (announced as `createWithMaterials` does) → `ConnectProjectStatus`; a route of its own, so the released creates stay closed and never stop), `structure.get` GET / `structure.submit` POST `/project/:id/structure` (`ConnectStructureSubmitBody { revision, choice?, structure?, advise?, ideas? (≤ `CONNECT_STRUCTURE_IDEAS_MAX`), confirm? }` → `ConnectProjectStructure { projectId, origin (`ConnectStructureOrigin`), status (`ConnectStructureStatus` values, typed a plain string), revision, choice, suggestion?, structure, proposal? { structure, rationale, changes }, issues, kinds, ideas, lastError?, refusal?, readonly? }` — the preliminary record during creation or conversion, the card after; the ownership gate only, an advice round's gate is the handler's), `attach` POST `/project/attach`, `confirm`, `confirmWithReferences` POST `/project/:id/confirm-with-references` (the confirm body; the init refreshes the references), `confirmImplementation` POST `/project/:id/confirm-implementation` (`ConnectConfirmImplementationBody` — the confirm body plus a REQUIRED `implement: ViableImplementChoice` (`preview` \| `spec`), the choice at the specification approval) → `ConnectProjectStatus`, `status`, `reinit`, `modify`, `rename` (`ConnectRenameBody { name, description? }` — the name, brief and code, never the address) under `/project/:id/…`, `branding.get` GET / `.save` POST `/project/:id/branding`, `branding.credit` POST `/project/:id/branding/credit` (`ConnectBrandingCreditBody { hideCredit }`, the `Whitelabel` paid gate), `branding.copyDefaults` POST `/project/:id/branding/copy-defaults` — all four with `?scope=` (`ConnectScopeQuery`), `kit.describe` GET / `kit.apply` POST `/project/:id/kits`, `apps` GET `/project/:id/apps` → `ConnectAppsView { projectId, local, recorded, apps: ConnectAppView[], areas?: ConnectAreaView[], worker? }` (`ConnectAppView { name, mount, areas, main, url?, build?, backend?, cause?, causeKind?, pending? }`; `ConnectAreaView { key, kind, segment, app, path, label?, marker? }` — every area a story may name, built by `connectAppsHelper.areasOf(map)`; plain strings, `cause` ≤ `CONNECT_APP_CAUSE_MAX`; a route of its own, never a field of the project status — cloud: the map + each app's live state, local: the map alone), `destroy` DELETE `/project/:id` → `ConnectProjectSummary` — ownership only (the tree declares no force-unlock; `ConnectAgentLock { locked, task?, lockedAt? }` is `ConnectProjectStatus.agent` and `stop`'s answer), `llm.get` GET / `llm.set` POST `/project/:id/llm` (`ConnectProjectLlmBody { llmMode: ConnectLlm \| null }` — `null` inherits — → `ConnectProjectSettings { llmMode, effective, canUseLocal }`, the set the `LocalLlm` paid gate); `activity` GET `/project/:id/activity` (`ConnectActivityQuery` — a feed query + `detail`) → `ConnectFeedPage`; a NEW project's files: `createWithMaterials` POST `/project/with-materials` (`ConnectCreateWithMaterialsBody` — the closed create body's properties + `materials: ConnectMaterialsAnnouncement { files, bytes }` within `MATERIALS_LIMITS`) → `ConnectProjectStatus`; `materials` — `@owlmeans/upload`'s `makeUploadProtocols` under `base` (`alias` `connect.project.materials.base`, path `/project/materials`, `sessionParam: 'id'`, `maxFileBytes: MATERIALS_LIMITS.fileBytes`) WITHOUT its `open` and `abort`: `state` GET `/:id`, `file` PUT `/:id/file` (stream), `remove` DELETE `/:id/file/:file`, `seal` POST `/:id/seal` (→ `UploadSession`), plus `draft` POST `/:id/draft` (`ConnectMaterialsDraftBody { force? }` → `ConnectMaterialsState { state, files, bytes, rejected, lastError? }`), `catalogue` GET `/:id/catalogue` → `ConnectMaterialCatalogue` (the state + `entries: MaterialIndexEntry[]` + `references?` / `generated?`), `read` GET `/:id/content` (`ConnectMaterialQuery { path }`) → `ConnectMaterialText { path, source: ConnectMaterialTextSource (transcript, text, generated) \| null, text, length, truncated? }` cut at `CONNECT_MATERIAL_TEXT_MAX` — ownership only; `materials.base` is a third base `connectRef` leaves out; the files of a work card, a request or a steering message (a BATCH, analysed only when its owner starts): `batches.open` POST `/project/:id/batches` (`ConnectBatchOpenBody { kind: MaterialsBatchKind, card? (required for `card`, refused otherwise), readReferences? }` → `MaterialsBatchView` — a card's batch created or re-opened, one per card; a request/steer batch new each time), `batches.{state,file,remove,seal}` — the same upload tree under its own base (`connect.project.batches.base`, path `/project/batches`, session = the batch id, no `open`/`abort`), `batches.view` GET `/project/batches/:id/view` → `MaterialsBatchView`; `requestWithMaterials` POST `/project/:id/request-with-materials` (`ConnectRequestWithMaterialsBody { prompt, batch? }`) → `ConnectRequestView` and `steerWithMaterials` POST `/project/:id/steer-with-materials` (`ConnectSteerWithMaterialsBody { prompt, batch }`) → `AgentSteerResult` — routes of their own, so `request` and `steer` keep their closed bodies; ownership only, saving or uploading spends nothing; `batches.base` is a fourth base `connectRef` leaves out |
| `config` | `get` GET / `save` POST `/project/:id/config` (`?scope=`; the save `ConnectConfigSaveBody { backend?, frontend? }` — lists of `ConnectConfigValue { name, value }`, a name matching `CONNECT_CONFIG_NAME_PATTERN` ≤ `CONNECT_CONFIG_NAME_MAX`, a value ≤ `CONNECT_CONFIG_VALUE_MAX`, ≤ `CONNECT_CONFIG_SAVE_MAX` per side), `recollect` POST `/project/:id/config/recollect` → `ConnectProjectConfig { scope, backend: ConnectConfigVariable[], frontend: ConnectFrontendVariable[] }` — ownership only |
| `story` | `status` GET `/project/:id/story/:storyId/status` |
| `cards` | the cards wire (`src/connect/cards/types.ts`), ownership only, no paid kind: `status` GET `/project/:id/cards/:cardId/status` (`ConnectCardParams`) → `ConnectCardStatus { projectId, card: ConnectCardBrief + intrinsic/description?/warning?/container?/typeBy?, members?, plan?: WorkPlan, proposals?, inputs?: ConnectCardInput[] { name, kind: variable \| secret, status, set } — never a value —, inputsUrl?, run?, waitingFor?, pendingInquiry?, updatedAt }`; `together` POST `/project/:id/cards/together` (`ConnectCardsTogetherBody { cards ≤ CONNECT_CARDS_TOGETHER_MAX, start?, title?, key? ≤ CONNECT_CARDS_KEY_MAX }`) → `ConnectCardsTogetherView { spec, code?, members, started }`; `plan` GET `/project/:id/cards/plan` → `ConnectCardsPlanView { assignment: LooseCardAssignment, loose, containers }`; `runAll` POST `/project/:id/cards/run-all` (`ConnectCardsRunAllBody { assignment }`) → `WorkcardBatchView`; `rerun` POST `/project/:id/cards/rerun` (`ConnectCardsRerunBody { card, scope: WorkRerunScope }`, closed) → `ConnectCardsRerunView { card, code?, scope, members, started }` — a container started for exactly those members; `repair` POST `/project/:id/cards/repair` (`ConnectCardsRepairBody { card }`, closed — the web's `CardRepairArgs`) → `ConnectCardsRepairView { card, code?, accepted }` — a failed card whose design a design-repair contradiction blocked: a free-flight fix of the project's code, then the card's last assignment started again (accepted, it runs detached); `materials.get` GET `/project/:id/cards/:cardId/materials` → `ConnectCardMaterials { batch: MaterialsBatchView | null }` (`null`: nothing ever attached), `materials.read` GET `…/materials/content` (`ConnectMaterialQuery`) → `ConnectMaterialText`, `references` POST `/project/:id/cards/:cardId/references` (`ConnectCardReferencesBody { readReferences }`, the batch created when absent) → `ConnectCardMaterials` — whether the card's text is read for links, research requests and packages at its Start; files go up through `project.batches`. Beside them `project.request` POST `/project/:id/request` (the `modify` body) → `ConnectRequestView { kind: TriageKind, cards?: ConnectRequestCard[], start?: ConnectRequestStart { card, started, refusal? } }` — a request triaged first; `modify` keeps its exact behaviour |
| `files` | `list` GET `/project/:id/files`; `get` GET / `save` POST / `remove` DELETE `/project/:id/files/content` (`ConnectFileQuery { path }` ≤ `CONNECT_FILE_PATH_MAX` in the query; the save body `ConnectFileSaveBody { path, content }` — the whole file) → `ConnectFileContent { path, content }` / `ConnectFileWritten { path, buildWarning? }`; `meta` GET `/project/:id/files/meta` (`ConnectFileMetaQuery { kind: MetadataListKind, category?: SpecCategory }`, the category a nullable enum carrying `null`) → `string[]` — ownership only; `changes` GET `/project/:id/files/changes` (`ConnectFeedQuery`) → `ConnectFileChanges` (a feed page + `watching`) |
| `sandbox` | `run`, `restart`, `stop`, `rebuild` POST `/project/:id/sandbox/<verb>` → `ConnectSlotView` — the PREVIEW workload, ownership only; `restartApp` POST to the preview's per-app restart route (the sandbox route with the app name and the `restart` verb) (`ConnectAppParams { id, app }` — `APP_NAME_PATTERN`; `ConnectAppRestartBody { api?, web? }`, closed) → `ConnectAppsView` — one app of the preview while its siblings keep serving, ownership only |
| `slot` | `list` GET `/slot` → `ConnectSlotView[]` — the organization's workloads, ownership only |
| `client` | `identify` GET `/client` → `ConnectClientView { kind, version?, via, inference }` — how the platform sees the caller; under `base`, no paid kind |
| `git` | `status` GET `/project/:id/git` → `ConnectGitState { connection: ConnectGithubConnection \| null, git: ConnectGitStatus \| null }`; `log` GET `/project/:id/git/log` → `ConnectGitCommit[]`; `commit` POST `…/git/commit` (`ConnectGitCommitBody { message }` ≤ `CONNECT_GIT_MESSAGE_MAX`) → `ConnectGitCommitResult`; `discard` POST `…/git/discard` → `ConnectGitStatus`; `revert` POST `…/git/revert` (`ConnectGitRevertBody { hash }`, `CONNECT_GIT_HASH_PATTERN`) → `ConnectGitRevertResult { commit, dbWarning? }` — ownership only |
| `github` | `authorize` POST `/project/:id/github/authorize` → `ConnectGithubAuthorize { authorizeUrl }` (the address the PERSON opens — NO completion route exists); `publish` POST `…/github/publish` (`ConnectGithubPublishBody { repoName?, private?, existing?: { owner, repo } }`) → `ConnectGithubConnection`; `push` / `pull` POST → `ConnectGitSyncResult`; `disconnect` POST → `{ connection: null }`; `repos` GET `…/github/repos` (`ConnectGithubRepoQuery { page?, search? }`) → `ConnectGithubRepoList`; `branches` GET `…/github/branches` (`ConnectGithubBranchQuery { owner, repo, page? }`) → `ConnectGithubBranchList`; `link` POST `…/github/link` (`ConnectGithubLinkBody { owner, repo, branch? }`) → `ConnectGithubLinked` — ownership only; names ≤ `CONNECT_GITHUB_NAME_MAX`, branch ≤ `CONNECT_GITHUB_BRANCH_MAX`, page ≤ `CONNECT_GITHUB_PAGE_MAX`, search ≤ `CONNECT_GITHUB_SEARCH_MAX` |
| `production` | `status` GET `/project/:id/production` → `ConnectProductionStatus { workload: ConnectSlotState \| null, domain: ConnectProductionDomain \| null }`; `publish` (the `PublishedSites` paid gate — a LIMIT gate), `restart`, `stop` POST `…/production/<verb>` → `ConnectProductionStatus`; `domain.attach` POST `…/production/domain/attach` (`ConnectProductionDomainBody { domain }` — `CONNECT_DOMAIN_MIN`…`CONNECT_DOMAIN_MAX`, `CONNECT_DOMAIN_PATTERN`; the `CustomDomain` paid gate), `domain.verify` / `domain.detach` POST → `ConnectProductionDomain \| null`; `auth.get` GET `…/production/auth` → `ConnectProductionAuth { clientId, issuerUrl, secretSet, redirectUris, generatedHost, customDomain? }` and `auth.redirects` POST `…/production/auth/redirects` (`ConnectProductionRedirectsBody { redirects }` — ≤ `CONNECT_REDIRECTS_MAX` addresses of ≤ `CONNECT_REDIRECT_URI_MAX`) → `ConnectProductionRedirects { redirectUris }`, both the `ProductionStandalone` paid gate. The production workload, never the preview; NO `run` verb (a stopped site comes back by `restart`) and NO secret or reveal anywhere |
| `iam` | The generated app's sign-in, the owner console's twins under `/project/:id/iam` — ownership only, NO paid kind: `permissions` GET `…/permissions` (`ConnectScopeQuery`) → `IamPermissionsResponse`, `defaultUpdate` POST `…/permissions/default` (`IamDefinitionUpdate`); `grants.list` GET `…/grants` (`IamGrantsQuery`), `.assign` POST `…/grants`, `.revoke` POST `…/grants/revoke` (`IamAssignGrant` / `IamRevokeGrant` — one subject); `users.list` GET / `.invite` POST `…/users`, `.update` POST `…/users/:profileId`, `.remove` POST `…/users/:profileId/remove` (`IamScoped` body); `organizations.list` GET `…/organizations`, `.update` POST `…/organizations/:entitySlug`, `.members` GET / `.addMember` POST `…/:entitySlug/members`, `.updateMember` POST `…/members/:profileId`, `.removeMember` POST `…/members/:profileId/remove`; `groups.list` GET / `.ensure` POST `…/:entitySlug/groups`, `.update` POST `…/groups/:group`, `.remove` POST `…/groups/:group/remove`, `.members` GET / `.addMembers` POST `…/groups/:group/members`, `.removeMembers` POST `…/members/remove`. Params `ConnectIam{User,Organization,Member,Group}Params` (`id` = the project). Every write a POST with `scope` in its body; every read `scope` in the query; NO staff-sync twin |
| `convert` | `create` POST `/convert`, `createWithChoice` POST `/convert/with-choice` (`ConnectConvertCreateWithChoiceBody` = the create body + `CatalogueChoice`, settled at import), `check` GET `/convert/:id/check`, `start`, `proceed`, `purge` POST `/convert/:id/…`, `status` GET `/convert/:id` |
| `inquiry` | `answer` POST `/project/:id/inquiry/:inquiryId` |
| `pipeline` | `state` GET `/pipeline/:id/:runId`, `resume` POST `/pipeline/:id/:runId/resume` |
| `call` | `collect` GET `/call/:callId` (query `wait` ≤ `CONNECT_CALL_COLLECT_WAIT_SEC`) → `ConnectCallResult` — under `base` (guard + ownership gate), never the paid gate |

- No socket, capability view, session read, heartbeat, conversion cancel, token create, consent
  grant or terms route exists. A project has ONE inference setting — the person's preference
  (`account.llm`) and a project override (`project.llm`, `null` inherits) — read and written through
  the same shapes (`ConnectProfileSettings(View)`, `ConnectProjectSettings`, `ConnectLlmBody`,
  `ConnectProjectLlmBody(Schema)`) by the browser's API and the connector alike; both writes carry
  the `LocalLlm` paid gate. The setting is a DEFAULT (the browser's, a URL-configured host's): a stdio
  connector's own `llm` is what its session attached with. A conversion carries no mode of
  its own: like every run it follows the session that drives it, and `ViableProjectFieldsSchema`
  refuses any other inference key on a card.
- Who performs the model calls is the connector's `llm` and nothing else: `ConnectExecutor.Model`
  is advertised exactly when it is `local` (every model call is then the parent's), never in the
  cloud mode; `Human` is advertised always. `ConnectExecutor.WebSearch` (`web-search`) goes with
  `Model` from a connector whose envelope carries the search rule: only such a session is handed
  `ModelTaskMode.Search` tasks (the worker runs its own web search; answer `{ text, sources,
  queries? }` or `{ unavailable: true }` per the task's `outputSchema`, submitted as a `json` result).
  A connector that never advertised it — every one released before — is never sent one, and its
  delegated runs do no online research.
- `project.create` (`ConnectCreateBody`) and `convert.create` (`ConnectConvertCreateBody`) carry
  `sessionId?` — the caller's UNATTACHED delegated session; its pre-card checks are performed by
  that session's parent, and absent the platform performs them. A nullable id like every other
  (`{ ...idValue, nullable: true }`), and both bodies stay `additionalProperties: false`.
- A new route is added here first (alias, declaration, `connectRef` entry), then bound in every
  runtime that serves or calls it — a route declared on one side alone is an unexplained 404. Raw
  aliases stay private to declaration modules; consumers receive protocol objects.
- NO card create/edit/delete routes: a card of every work type is a planning card, listed, created,
  edited, retyped, deleted and started through the planning tree the platform mounts beside the
  connector (`makePlanningProtocols`); the `cards` branch carries only what planning cannot (a status
  with members, plan and inputs; together; Run all's plan and run), and `story.status` stays the legacy
  user-story read, unchanged.
  `ConnectProjectStatus.project` flattens the project card into a parent agent's names (`name` =
  title, `alias` = code, the three brief bodies) plus `status` and `intrinsic`;
  `ConnectConfirmBody` carries the three brief parts including `designSystem`.
- `convert.start` and `convert.proceed` carry `confirm?: boolean` (`ConnectConvertStartBody(Schema)`
  — the start's whole body — and `ConnectConvertProceedBody(Schema)`): a PERSON agreed to what the
  step costs. The platform refuses a step that would use the plan's conversion or spend credits
  without it (`ConnectConfirmationRequired`); a `null` is "not confirmed", never a refused body.
  The proceed body also carries `update?: ConnectConvertProceedUpdate` — `name`, `description`,
  `specification`, `vision`, `designSystem`, closed, never the alias — the person's edits to what
  the analysis drafted, which the platform accepts only with the decision that starts the extraction.
- **A workload crosses the wire as a projection.** `ConnectSlotState` (`id`, `kind`, `status`,
  `slug`, `host?`, `initialized?`, `lastError?`, `buildWarning?`, `backendWarning?` — `kind` and
  `status` plain strings for the version skew) is `ConnectProjectStatus.slot`; `ConnectSlotView` adds
  `projectId?` for the sandbox answers and the workload list. Never a namespace, workload, volume or
  key: those are the deployment's infrastructure names.
- Branding routes hang under `base` (guard + ownership gate). The save body
  (`ConnectProjectBrandingSaveSchema`) is a PATCH of the text fields (`ConnectProjectBrandingFields`)
  with structural bounds only (`CONNECT_BRANDING_*_MAX`, each equal to its platform twin); value
  acceptability is the platform's rule on the MERGED record. The platform credit is READ-ONLY on
  `ConnectProjectBranding.credit` (`ConnectBrandingCredit { hidden, requested, entitled }`, optional
  for a platform that predates it) and changes only through `branding.credit`, a project route
  declaring a paid kind (`Whitelabel`), beside `session.openDelegated`, the two preference writes and
  the production routes.
- **Git crosses as self-contained mirrors** (`connect/git/types.ts`): the same fields as the
  platform's `@owlmeans/git/model` and `GithubConnection`, no git dependency here, every status a
  plain string (version skew). NO shape carries the GitHub token, and no body has a field one could
  travel in (`additionalProperties: false`).
- **Production crosses as projections** (`connect/production/types.ts`): the workload as the slot
  state, the domain with its two DNS records (`customDomain` → `cnameTarget`, `dcvName` → `dcvValue`)
  and the provider's raw states, every status a plain string. The production sign-in's client secret
  has NO field: `ConnectProductionAuth.secretSet` says whether one exists. Each paid route declares
  its kind (`PublishedSites`, `CustomDomain`, `ProductionStandalone`), so every paid kind is in use.
- **The owner console's IAM is ONE contract for both doors** (`./iam-console`, re-exported by the
  barrel): the browser's `back.iam` routes and the connector's `connect.iam` twins validate the SAME
  body schemas, so a field cannot be admitted by one and refused by the other. Every object is closed —
  an organization travels by `entitySlug`, a group by key, never a record id; a grant names exactly one
  subject (`OneSubject`); its nullable enums carry `null`. `IamRefused` stays the platform's class; the
  marker it writes (`IAM_REFUSED`) is declared here.
- **Grant modes and origins follow `@owlmeans/iam`, never a hand-written list**: `ModeProp` is
  `Object.values(IamGrantMode)`, so the revoke-only `all` and `inherit` are admitted on BOTH bodies —
  the IAM refuses them on a grant, the schema does not duplicate that rule. The bodies' docs state the
  semantics: a whole-permission revoke of a declared definition RESTRICTS the subject (it also loses
  what it inherits — default class, group, bundle); `mode: inherit` takes back only the subject's own
  value (grant or restriction), resources untouched. `IamGrantsResponse` lists what is held — origin
  `direct`, `default`, `group` (`through`) or `bundle` (a group's own listing) — plus the inherited
  grants a subject's own restriction withholds, `restricted: true`, never held.
- **The browser's sockets are cursor feeds here** (`connect/feed/types.ts`): `ConnectFeedRecord`
  (`kind: ConnectFeedKind`, `at`, `run?`, `projectId?`, `storyId?`, `slotId?`, `action?`, `agent?`,
  bounded `text?`, small `data?`) — a projection, never the record behind it; `ConnectFeedEntry` adds its
  `id`; `ConnectFeedPage { cursor, entries, gap }`. A cursor is a stream id
  (`CONNECT_FEED_CURSOR_PATTERN`, ≤ `CONNECT_FEED_CURSOR_MAX`; `CONNECT_FEED_START` = `0-0`), a page
  ≤ `CONNECT_FEED_LIMIT_MAX` (default `CONNECT_FEED_LIMIT_DEFAULT`), a hold ≤ `CONNECT_FEED_WAIT_MAX_SEC`
  (20 s). `ConnectFeedDetail` (`progress` | `thinking`) is a nullable enum carrying `null`. The three
  feed routes are GETs with no paid kind — the tree still declares NO socket.
- `ConnectScopeQuery` (`ConnectScopeQuerySchema`) names `ephemeral` (the default — the preview's set)
  or `production` (its own set, taken at a Publish) — a nullable enum carrying `null`, never `local`.
- **A backend variable's VALUE never crosses the connector.** `ConnectConfigVariable` is `{ name, set }`
  only; a frontend variable (`ConnectFrontendVariable`) adds its public `value` — it is baked into the
  bundle every visitor loads.
- **Request now, collect later.** In the delegated mode a write may wait on a model call the
  connector's own parent performs, longer than an edge holds a response. The connector names every
  non-GET request with `CONNECT_CALL_HEADER` (`x-viable-call`, a UUID it generated and reuses on a
  retry); the platform holds a named call `CONNECT_CALL_ACCEPT_MS` (20 s), then answers 202
  (`EntrypointOutcome.Accepted`) with `ConnectCallPending { pending: <id> }`; `call.collect` holds up
  to `CONNECT_CALL_COLLECT_WAIT_SEC` (25 s) per poll and answers `ConnectCallResult { state, outcome?,
  value?, error? }` — `settled` carries the value the call would have answered with (the empty schema
  `{}`, never `nullable` without a type) or `error`, the call's failure as `ResilientError.marshal`
  writes it; a pending call whose heartbeat is older than `CONNECT_CALL_LOST_MS` (90 s) is `lost`.
  The collection is transport, not domain: no `ConnectorApi` member and no generic job endpoint.
- **A connector names its edition in a header, never in a body.** `CONNECT_CLIENT_HEADER`
  (`x-viable-client`) carries `<kind>` or `<kind>/<version>` on every request; `connectClientHelper`
  reads and writes it and never throws. `parse`: absent or empty → `Legacy` (platform-side only: a
  connector or SDK from before the header, which behaves exactly as it always did); the kind is
  case-insensitive, an array header reads its first value; a kind this version does not know — or
  an explicit `other` — is `Other` with the raw value kept (≤ `CONNECT_CLIENT_RAW_MAX`) and may do
  whatever `Legacy` may (fail-open); a version over `CONNECT_CLIENT_VERSION_MAX` is dropped, never
  cut. `format` writes `<kind>[/<version>]`, an `Other` client as its raw value. `mayInfer(kind)` is
  `false` exactly for `CONNECT_CLIENT_NO_INFERENCE` — `viable-claude`, `viable-codex`,
  `hosted-claude`, `hosted-openai`: those never open a delegated session, advertise `Model`, take or
  answer a model task, or write a `local` preference. `hosted` (`/mcp`) is not in it.
- **What the platform learns of the caller travels on routes of its own.** `ConnectSession.client?`
  (`ConnectSessionSchema.client`: a nullable closed object — `kind` enum, `version`, `raw` bounded)
  records the edition that opened a session; `ConnectSessionOpen` and `ConnectSessionView` carry no
  such field, because an older platform refuses an extra body field (`additionalProperties: false`)
  and an older connector may validate an answer. `client.identify` is the one place the view is
  read; `ConnectClientView` is plain strings for the version skew.
- Long work is read through its domain view — `ConnectProjectStatus`, `ConnectStoryStatus`,
  `ConversionStatusView`, `ConnectPipelineState` — each composing its record, run, pending inquiry
  and `waitingFor` reason; none exposes a generic operation id. A new long-running domain extends
  its view and endpoint, never a parallel polling vocabulary.

## The agent's controls and card batches (`src/batch/`, in the barrel)

A person can Run all (a BATCH: cards started one after another — `batch.start` over planned and designed
user stories in the order the platform chooses for building, or Run all's accepted assignment through
`cards.runAll`: planned and designed cards of any type in the given order, existing specs first, the new spec
last), Stop what the agent runs, and Steer a running open-ended change. The wire keeps its stored
names (`stories`, `storyId`, the stop scope `story`, the `story-batch-*` markers); they name any work
card. The browser's routes are the platform's; the connector twins are
`connect.project.{stop,steer,batch.*}` and `connect.cards.{plan,runAll}` above. Every name crossing a
boundary is declared here once:

- **Enums** (`consts.ts`): `WorkcardBatchKind` (`stories` — a person's Run all; `conversion` — a
  conversion's implementation stage), `WorkcardBatchStatus` (`ordering`, `running` — `WORKCARD_BATCH_LIVE`,
  at most one per project; `completed`, `cancelled`, `halted` final), `WorkcardBatchOutcome` (`completed`,
  `failed`, `stopped`, `skipped`, `refused` — a card with one is never started by that batch again),
  `WorkcardBatchOrderSource` (`model`, `graph`, `board`), `AgentStopScope` (`run`, `story` — the card
  running, in design or in progress, `batch`).
  Bounds `WORKCARD_BATCH_MAX` (256), `AGENT_STEER_PROMPT_MAX` (16384, a free-flight prompt's),
  `WORKCARD_BATCH_REASON_MAX` (1024); `WORKCARD_BATCH_STALLED` (`'stalled'`) is the halt reason of a card
  nothing runs any more — every other halt reason is a refusal marker.
- **Shapes** (`types.ts`): `WorkcardBatchView` names cards by CARD id (`stories` in implementation
  order, `codes` id → card code for display, `outcomes` id → outcome, `current` the one last started,
  `ordering?: WorkcardBatchOrdering { source, reasons }` keyed by id), dates as ISO strings;
  `WorkcardBatchStartArgs { stories? }` (omitted or `null` = every planned or designed user story), `AgentStopArgs { scope?,
  storyId?, confirm? }`, `AgentSteerArgs { prompt }`, `AgentSteerResult { queued: true, id }`.
- **Schemas** (`schemas.ts`): the three bodies are closed with nullable optionals (`scope` a nullable
  enum carrying `null`); `stories` is unique and bounded but may be EMPTY — the platform answers that
  as the phrased `WorkcardBatchEmpty`, not a schema 400. `WorkcardBatchViewSchema` is a closed wire view
  (maps as `additionalProperties`), never a collection validator.
- **The lock view carries the controls**: `ConnectAgentLock` gains optional `stopping`,
  `stoppingStoryId`, `stopScope` and `steerable`, each set only while it applies; it is what
  `connect.project.stop` answers and `ConnectProjectStatus.agent`.
- **Refusals** (`errors.ts`, in the `viable-project:` family over `ProjectError`): `AgentNotRunning`
  (409, `viable-project:agent-not-running:<what>`), `WorkcardBatchActive` (409,
  `viable-project:story-batch-active:<batchId>`), `WorkcardBatchEmpty` (400,
  `viable-project:story-batch-empty[:<detail>]`). The markers are `AGENT_NOT_RUNNING_MARKER`,
  `WORKCARD_BATCH_ACTIVE_MARKER`, `WORKCARD_BATCH_EMPTY_MARKER`; readers match them by substring. The
  platform throws these classes and never redeclares them.

## The intent-first hand-off (`./intent`)

A prompt typed on the PUBLIC site (a static app that cannot import the platform repo) reaches the
platform through this subpath: the site, the API services (stash and pickup may be served by
different ones) and the manager web agree on every address, schema and step. Platform side:
`/intent-first`.

- **Two guest routes and three screens, no guard, no gate, no service.** `stash` POST
  `/public/intent` (`{ prompt 1..INTENT_PROMPT_MAX (8192), consent: const true }` →
  `{ ref, expiresAt }`), `pickup` POST `/public/intent/pickup` (`{ ref }`, exactly
  `INTENT_REF_LENGTH` (24) Base58 → `{ prompt }`), `landing` (`frontend()` at `/start`, `sticky`) and
  `importLanding` (`frontend()` at `INTENT_IMPORT_PATH` = `/start/import`, `sticky`) and `proLanding`
  (`frontend()` at `INTENT_PRO_PATH` = `/start/pro`, `sticky`).
  Mount the tree OUTSIDE any guarded parent (a route inherits every ancestor's guard) and fill
  `service` yourself (the site binds `landing` with `{ routeOptions: { overrides: { service } } }`,
  which also makes its `url()` absolute).
- **The prompt never travels in a URL or a flow token.** The server keeps it `INTENT_TTL_SECONDS`
  (120) under the unguessable `ref` and collects it with one `GETDEL`; only `?ref=`
  crosses (the flow payload is unescaped CSV and the token unsigned).
- **`intentFlow` is walked on both sides and never becomes the live flow model.** `compose`
  (initial, the site) →`handoff`→ `land` (initial, the landing) →`review`→ `review` (`HOME`), plus
  the EXPLICIT `land` →`sign-in`→ `sign-in` (`DISPATCHER`) →`next`→ `review`. A signed-out visitor
  is parked with `flowLandingOf(context).suspendFlow` at `sign-in`. The parameter is `?ref=` — never `?flow=` (`web-flow`
  parses it on every page load) and never `?intent=` (the login surrogate window owns it).
- **CORS is not declared here**: the routes ride the global `origin: '*'` (no credentials);
  `makeIntentProtocols` carries a `TODO(cors)` naming the origins to keep if that is restricted.
- **The second intent — import an existing project — is a plain link, no stash.** The visitor
  brings no text, so the site links straight to `importLanding` (its absolute URL is
  `new URL(INTENT_IMPORT_PATH, <platform web>)`); nothing crosses but the consent linker's `owlcc`.
  `intentFlow` is not walked for it: its `land` step is `/start`, and the import landing needs only
  the way on after sign-in, which is `HOME` for both.
- **The third intent — subscribe to Pro — is a plain link too.** The site's pricing Pro button
  links to `new URL(INTENT_PRO_PATH, <platform web>)`; nothing crosses but `owlcc`, nothing is
  stored in the browser: the platform's landing parks its own billing deep link through sign-in.
- **The browser draft is IndexedDB, per origin — ONE record slot for both intents.** `IntentDraft`
  (`id`, `ref`, `prompt`, `expiresAt`) is kept between pickup and decision (`INTENT_DRAFT_TTL_MS`,
  24 h); `IntentImportDraft` (`id`, `kind: INTENT_IMPORT_KIND`, `expiresAt`) holds the import wish
  for `INTENT_SUSPEND_TTL_MS` (30 min — the sign-in it rides through). The newest intent replaces the
  other; a record is an import iff its `kind` says so (a prompt draft carries none). Expiry is
  checked on read.

## Slot metadata keys: optional means omitted

`SlotMetadata` is what the platform signs and pushes into a slot; the publisher refuses the WHOLE
configuration with a 401 when the body carries a key its schema does not know. A key added after
slots exist is therefore OPTIONAL in the type and OMITTED from a push while unset:
`brandingGoogleTag` (in `metadataConfigs`), `cspSources` (in `SlotListMetadata`), `iamTenancy`
(the tenancy flags that are on, `users,operators` — the target backend's `IAM_TENANCY`). The build
ENVIRONMENT differs: `brandingEnv` always emits every `BRANDING_ENV_KEYS` entry,
`BRANDING_GOOGLE_TAG` as `''` when unset (the build reads `''` as "none"). `BRANDING_PRODUCT` is
always `''`: `projectName` is the project's ALIAS (a slug), never a product name; the human-readable
one is the target's own `APP_TITLE` (from the card's `title`), which the build falls back to
(`tests/branding.spec.ts`).

`metadataConfigs` / `metadataLists` / `metadataSecrets` enumerate what is STORED (one
`project-config` / `project-secret` row per key). `metadataSecrets` holds the workload credentials
the platform mints: `oidcClientSecret`, `dbAppPassword`, `valkeyPassword` and `appSecret` — the
workload's own secret, minted once per scope and never rotated, which the target reads as
`APP_SECRET_ENV` (`APP_SECRET`, set after the owner's variables; at-rest encryption keys derive
from it). None of them is ever an owner variable's name. `cspSources` and `iamTenancy` are not owner
settings, so they are on the type only (`iamTenancy` is computed from the project card at every push); the Google tag's CSP hosts never travel in it — the publisher derives them from
`brandingGoogleTag`. Push rules: `/slot-config`.

## Apps and areas: one map every runtime reads (`src/topology/apps*`, `src/areas/`)

A target is a set of **apps** — a web + api package pair each, under its own path of the project's
ONE host, over the shared `common`, `backend` and `worker`. `AppMap { areas, apps }` says which:

- **`AreaDescriptor { key, kind, segment, label?, marker? }`** — `kind` is the closed `ProjectArea`
  (access, surface and every analysis rule key off it), `key` names the instance. The four standard
  areas (`STANDARD_AREAS`) are keyed by their kind; a custom area (only on an explicit request) has its
  own key (`AREA_KEY_PATTERN`, never `--`) and, when signed-in, may carry `marker: project--<key>`
  (`appMapHelper.markerOf(key)`; `AREA_MARKER_PREFIX`) — its area gate's one parameter, declared on the
  project's client by the platform (`markedAreasOf(map)` lists them).
- **Every REFERENCE to an area is its key** (`AreaKey`, a kebab-case slug, `AREA_KEY_PATTERN`) — never
  the kind: `ViableWorkcardFields.area` (+ `areas?`), `WorkcardDraft.area` (and every draft built on it —
  connecting, merged, requested), `UserStory.area`, `WorkcardDesign.area` (+ `areas?`),
  `WorkcardDesignScreen.area?`, `ScaffoldAreaPlan.area`, `RegistryAllocation.area`, `WorkcardMeta.area`,
  `NavEntry.area`, `TargetPackageDescriptor.areas?`, `ConversionWorkcardRef.area`, `WorkcardProofDocMeta.area`.
  The four standard keys are the kinds' words, so a record written before custom areas (`area:
  'user'`) is a valid key unchanged and a standard project's values are byte-identical. Persisted
  schemas check the SHAPE (`type: string` + `AREA_KEY_PATTERN` + `AREA_KEY_MAX`) — whether the map knows
  the key is the writer's check; there is no separate `areaKey` field anywhere. Model-answer schemas keep
  the closed four (`UserStoryDraftSchema`, `ScaffoldPlanAnswerSchema`'s area entry — a custom area's plan
  entry is written by code); `@owlmeans/viable` widens an answer's enum to the project's keys.
- **The kind is the map's**: `appMapHelper.kindOf(map, key)` is THE derivation every kind rule uses
  (`areaOf` for the descriptor; an unknown custom key reads as a signed-in user area at its own
  segment); `hasArea(map, key)` — a standard key always, a custom one only where the map lists it (what a
  writer checks a card's `area` against); `keysOf(map)` — the four standard keys, then the map's own (the
  vocabulary a card may name).
- **`AppDescriptor { name, mount, areas, web, api, index }`** — `main` is mount `''`, packages `web`
  / `api`, index 0; any other app is `^[a-z][a-z0-9]{1,15}$` (no hyphen; not `RESERVED_APP_NAMES`),
  one mount segment outside `RESERVED_MOUNTS`, packages `<name>-web` / `<name>-api`, an index 1..9
  claimed once and never reused (index 10 would land on the boot check's port). `areas[0]` is the
  app's HOME area — its home screen carries the framework `HOME` alias.
- **Absent everywhere ⇒ `appMapHelper.legacy()`** — one `main` over the standard four. Nothing is
  rewritten for a project without a record, and every field below is optional and omitted for it.
- **`appMapHelper.validate(map)`** — guest belongs to `main` and is its home area, and so does every
  other public (guest-kind) area; a guest-kind area carries no marker, a marker is only `project--<key>`;
  every area served by exactly one app; unique names, mounts, indexes, packages and segments; reserved
  names, mounts and segments refused — `RESERVED_MOUNTS` is also every area's list (a standard area at its
  standard segment excepted): main's standing guest screens (`terms`, `privacy`, `cookies`), the sign-in
  hand-off every app's router answers at (`dispatcher`, `surrogate`, `authentication`, `consent`), the api,
  the assets and the reload channel; no main area shadowed by an app mounted at its segment. A segment one
  of an app's own SCREENS answers at is the writer's check (viable-agent's `add_area`, off the app's
  contract). `narrow(data)` reads untrusted data structurally and applies no rule — a writer validates.
- **Addresses are computed, never stored**: `areaRouteOf` (inside the app's router: `/` for its home
  area, else `/<segment>`), `areaUrlOf` (public: `/` + join(mount, home ? '' : segment) — the legacy
  map gives `AREA_PATHS`; the default split's operator area is `/admin/backoffice`), ports `apiPort` = `3000 + 10·index`, `webPort` =
  `5173 + index` (preview) / `8080 + index` (production), `apiBase` (`api` / `<mount>/api`, no leading
  slash), `appBase` (the api's `BASE_URL`: `''` / `<mount>`), `webBuildBase` (`/` / `/<mount>`),
  `apiEnvOf` / `webEnvOf` (main's are exactly the publisher's single-app values), `healthPath`
  (`/<mount>/api/healtz`), `marker` (`--viable-app=<name>`, `null` for main), `routes(apps)` (longest
  prefix first), `servicePorts(apps, kind)` (`api-<i>` / `web-<i>`). Every runtime asks this one object,
  so a port or a route order is decided once.
- **`defaultFor(areas)`** — the default split: guest + user → `main`, admin + operator → `admin`
  (`APP_DEFAULT_SPLIT`), only for the areas given; without admin and operator, one
  legacy-shaped `main`.
- **Records, one direction**: the project card's `fields.apps` (`ViableAppsDecision` — the map plus `by:
  default | request | owner`, the requester's verbatim `quote`, `at`) decides → `StackRef.apps` →
  the target's topology record (`TopologyDescriptor.apps?/areas?`, `TargetPackageDescriptor.app?/mount?`
  on the extra apps' packages; `appMapHelper.fromTopology` reads it, no or invalid apps ⇒ `[main]`) →
  the slot's pinned `slot.apps` (`SlotAppClaim { name, mount, index }`, `claimsOf`). A task's scope is
  `TaskExecutionState.app` (absent = main); a registry row names `RegistryAllocation.app` only when it
  is not main. The topology card parses `apps`/`areas` only when the WHOLE map narrows and validates —
  anything less reads as no apps — and renders an Apps table only for two or more apps.
- **Slot wire**: `SlotShellArgs.app` scopes `Build`, `ValidateWithRenderer`, `ValidateBackend`,
  `BootCheck`/`BootCheckStatus`, `DbSync`, `Validate`/`Bun` and `RestartApp` (absent or `main` = main,
  what an older publisher still does). `RestartApp { app }` restarts one app's api; `RuntimeInfo` →
  `{ capabilities, apps }` (`SlotRuntimeCapability.Apps` / `.RestartApp`). An older publisher answers
  both `Unknown command`, which reads as no capabilities — a caller checks the capability before
  sending a non-main `app`.
- **Integrity follows the record**: every V2 tree lists `sources/` (`readPlan` → `listWorkspace`), and
  a package there the record does not name is refused (`workspace-package`) in a tree split into apps,
  held to no lifecycle script (unreadable refused) in any other. A V2 `topology.md` naming two or more
  apps, carrying a `structure`, or naming any package beyond the five core ones under `sources/`, ⇒ the
  tree is verified against the record: each recorded package is core, app (an extra app's or a
  structure api/web/pair part's packages, held to main's web/api rules; the record to `app-map`), a
  worker part (`<n>-worker`, the stock worker's rules), a library part (`<n>`: `package.json`,
  `tsconfig.json`, `src/index.ts`, `<slug>-<n>`, `type: module`, exactly `tsc -b`), or other — the
  structure itself to `structure-map` (`validateRef`, whole, its packages named, tags owned, pairs =
  apps), each part's `workspace:` siblings to `part-dependency` (`edgesOf`); a structure tree refuses
  unrecorded packages like a split one. An other `library` to a build of exactly
  `TARGET_LIBRARY_BUILD_SCRIPT` (`tsc -b`, both sides trimmed) and no lifecycle script (manifest
  required where the listing shows its directory; name and module type are the person's), an other
  `bundle` to no lifecycle script; `buildOrderOf(record)` (the record's build order without such a
  bundle — app and part packages build like the core ones) is what the runtime builds;
  `protectedFilesOf(record)` adds every extra app's and part's package build files. Read through
  `collectTargetFiles(read, list)` (two passes: the base set, then `readPlan`'s extra files and the
  unrecorded manifests); a caller that skips the second pass fails closed on record-mode trees only. A
  clean core-only tree, the five core packages and one app, a record outside `sources/`
  or a V1 tree ⇒ the same report byte for byte (`/workload-integrity`).
- Specs: `tests/{app-map,card-apps,schema-apps,slot-apps,integrity-apps}.spec.ts`.

## The project structure: the parts a target is made of (`src/topology/structure*`)

A STRUCTURE widens the app map to every part a target's code lives in. `ProjectStructure { areas, parts }`;
a `StructurePart` is `{ name, kind, dependsOn, mount?, index?, areas?, queues?, purpose }` (`StructureRef` /
`StructurePartKeys` = the same without purposes — what run rows, `StackRef.structure` and `topology.md`
hold).

- **Kinds** (`StructurePartKind`): `common` (the stock one alone), `shared` (a server library; `backend` is
  the stock one), `library` (any part may compile against it, the web included), `pair` (web + api under a
  mount — an app of the map; `main` at `''`/index 0 is the stock one), `api` (`/<mount>/api` alone), `web`
  (screens alone, calling ONE api or pair), `worker` (a queue consumer; `worker` is the stock one). Stock
  parts `common`, `backend`, `main`, `worker` are always present (`STRUCTURE_STOCK_PARTS`). Packages
  (`packagesOf`): `<n>` for a library/shared part, `<n>-api`, `<n>-web`, `<n>-worker`; names
  `^[a-z][a-z0-9]{1,15}$`, never a `STRUCTURE_RESERVED_NAMES` entry.
- **Rules** (`validate(structure, { kinds? })` → `StructureIssue[]`, `code` a closed `StructureIssueCode` wire
  value, `message` one English sentence; `validateRef` the same without purposes): one web side and one api
  side per area (a pair counts as both), guest (and every public area) on `main` as its home; mounts, names
  and segments as `appMapHelper`'s; mounted parts share index space 1..9, extra workers their own 1..9, at
  most `STRUCTURE_PARTS_MAX` (24) parts; purposes trimmed, ≤ `STRUCTURE_PURPOSE_MAX`; a kind outside `kinds`
  (the kinds the caller admits; the platform admits every addable kind) is `kind-disabled`.
- **Edges** (`STRUCTURE_EDGE_RULES`): library → common/library; shared, api, worker, pair →
  common/library/shared; web → common/library plus exactly ONE api or pair it CALLS (its
  `BACKEND_BASE_URL`); acyclic; `STRUCTURE_REQUIRED_EDGES` are the edges the stamped packages always import
  (api/worker/pair → `common` + `backend`, web and shared → `common`). `edgesOf(s, part)` answers
  `{ packages, calls }`.
- **One record, a derived mirror**: `appMapOf(s)` keeps the PAIRS only, so `fields.apps`, `ConnectAppsView`
  and the published SDK read what they always read; one-sided apps live in the structure alone.
  `fields.structure` (`ViableStructureDecision`: the structure + `by: default | model | person`, `quote?`,
  `at`) is written only when `!isDerived(s)`, in the same `execute()` as the `apps` mirror
  (`decisionFieldsOf` → `{ structure?, apps }`, `STRUCTURE_APPS_BY` mapping `by`); `fromCard(fields)` reads
  it back (recorded, else derived from `apps`, else legacy). `topologyOf(s, base)` is the record a target
  carries; `fromTopology` reads it.
- **Addresses**: `appsOf` (every mounted part, index order), `workersOf` (queues default: the stock
  worker `jobs`, an extra worker its own name), `librariesOf` (build order), `webOf(s, area)` /
  `apiOf(s, area)` (where an area's screens / endpoints go), `normalize` (indices assigned, never reusing
  a `taken` one nor the index the static home site already holds — a part added beside the site never
  takes it; an unindexed site itself last, at the lowest free), `diff(before, after)` →
  `StructureChange[]` (an advice round's changes). The pairs' map does not list the site:
  `appMapHelper.nextIndex(map, taken?)` counts `taken` (the site's index) as used.
- **Slot wire**: `SlotShellArgs.part` scopes `RestartWorker` (absent/`worker` = stock), `Validate` and `Bun`
  (the part's own package; an unknown one → `Unknown part: <name>`); `RuntimeInfo` adds `parts?:
  SlotRuntimePart[]` only for a record naming a runnable part beyond the pairs; capability
  `SlotRuntimeCapability.Structure` (an older publisher lacks it — the platform answers
  `SlotRuntimeOutdated` rather than send `part`).
- Specs: `tests/{structure,structure-diff,schema-structure,integrity-structure,connect-structure}.spec.ts`.

## Stack types, blueprints, skill and persona names

The vocabulary is **Stack · Blueprint · Case**: a *stack* is the layered technology value
(`owlmeans-fullstack-ts`), a *blueprint* the kind of product built on it (`web`, `game`,
`work-management`, …), a *case* the sub-kind inside one blueprint (a work kind, a game kind, a bot kit).
Stored and released names keep their older spelling: the card's `fields.blueprint` holds the stack id,
`fields.blueprintCase` the blueprint id, `fields.caseBy` / `fields.caseQuote` belong to that blueprint;
a run row's `StackRef.case` holds the blueprint id; the released `describe_blueprints` catalogue lists
stacks as `blueprints[]`, their blueprints as `cases[]` and their cases as `categories[]`.

`src/stack/` holds only types and constants. A `Stack` has five REQUIRED build layers
(`technology`, `framework`, `template`, `createApp`, `packages`) and one OPTIONAL `experience` layer —
what the product does for its users, changing no dependency and no coder prompt. Read `experience`
only through a total helper: `landingGatePreferenceOf` (`LandingGatePreference.Allow` for no layer,
no key or an unknown value) and `tenancyHelper.tenancyOf`; `experience.coverage?: ProjectArea[]` (the
signed-in areas an initialization covers) is read through `@owlmeans/viable`'s
`stackHelper.coverageAreasOf`. An execution carries a `StackRef` — `id`,
optional `case` (the blueprint id; a run-row key), optional `tenancy`, optional `apps` (the card's app map),
optional `structure` (a `StructureRef`, only for a structure the map does not derive), optional `grants`,
`appBlueprints` and `projectCase` (below), an override patch — never a resolved stack. A person's choice made before the specification is a `CatalogueChoice` (`stack`,
`blueprint`, `case`, `botPlatforms`, `tenancy`; every key optional, absent = Auto; plain strings, settled
against the deployed registry by `@owlmeans/viable`'s `stackHelper.settleChosen`); `fields.caseBy`
(`ViableBlueprintBy`: `person` | `model`) records who chose the blueprint.

**What one app is built under** (`src/stack/app-blueprints*`): an entry names an app of the app map and holds `own` (a
`BlueprintPick { blueprint, case?, botPlatforms? }` in place of the project's blueprint) and `extra` (at most
`APP_BLUEPRINTS_EXTRA_MAX` (2) secondary picks: advice, never installed); a stored one adds `by` (`person` | `model`),
`why?` (≤ `APP_BLUEPRINTS_WHY_MAX`) and `at?`. An entry with neither pick is a decision — the project's blueprint alone —,
an absent one is none. The field is a LIST naming its apps, never a map, its schema without a `format` (the browser's
planning validator refuses one). `appBlueprintsHelper` is its only reader:

- `inForce(levels)`, nearest level first (the card, its containers, the project): the first level that names an app wins
  as a WHOLE; `normalize` keeps what holds by itself (one per app, no pick repeating another or the project's);
  `rename` follows an app renamed or removed.
- `refOf` → `StackRef.appBlueprints`: keys only, empty entries left out. Absent, no app has any; an EMPTY list is said on
  purpose — a card taking back what the project gives. `projectCase` is present only in a reference narrowed to one app
  (`case` is then that app's own): read the project's blueprint as `projectCase ?? case`.
- `isProjects(own, project)` says whether an own pick is what the project is anyway — the one test a screen and
  `normalize` drop it by: same blueprint and case, and for a bot no messenger the project's bot does not run in (a bot on
  another messenger is another bot, whatever its case). `samePick` leaves the messengers aside.
- `hashOf` digests what is decided, never by whom or why; `''` for nothing.

`Blueprint` (`web`, `scalable`, `ai-pipeline`, `ai-agent`, `game`, `work-management`,
`work-management-tenanted`, `bot`, `ai-bot`) and `GameKind` are what `fields.blueprintCase` /
`fields.gameKind` carry. `work-management-tenanted` is never classified directly: code picks it from
`work-management` when the project's tenancy decision has a flag on. `WorkKind` (`project`, `crm`,
`service-desk`, `inventory`, `recruiting`, `field-service`, `process`) is `fields.workKind` — which
ready-made card types and flows a work-management product starts from, changing no dependency —
and `fields.caseQuote` (≤ `CASE_QUOTE_MAX`) is the requester's sentence that blueprint was verified
against. A bot blueprint (`bot`, `ai-bot`) records `fields.botPlatforms` — platform id strings (each
matching `BOT_PLATFORM_ID_FORMAT`, at least one, unique, at most `BOT_PLATFORMS_MAX`; the supported
ids are viable-agent's platform table, listed by the catalogue as `SupportedStack.botPlatforms`)
— and `fields.botKit`
(`BotKit`: `moderation`, `support`, `intake` — what the bot is for), both nullable like `workKind`.
`BotKitAction` (`delete`, `warn`, `mute`, `ban`, `reply`, `record`, `agent`) is the kit's product
vocabulary — `warn` a reply to the sender, `record` the product's request record, `agent` the
product's agent — declared here, never in `@owlmeans/bot`. Keyword groups are the product's OWN
records (a type the pipeline designs and generates), never a stock bot record.
This package does not depend on `@owlmeans/bot`: a platform is a string id here, and the deprecated
`BotPlatform` enum in `blueprint/consts.ts` is a verbatim copy of the 0.1 one, kept only so older code
compiles — the one place a platform name appears in common.
`StackCapabilities.bot?` turns the stock bot packages on (connections, hook, receivers, activity);
it is optional and absent reads as off — the bot blueprints turn it on, any other project gains it by
a grant.

**A blueprint specializes a product; it never limits it.** What a card needs beyond its blueprint is a
`CapabilityGrantKey` — `model`, `agents`, `queue`, `schedule`, `kv`, `files`, `integration`,
`machine-auth`, `public-document`, `payment`, `planning` (the planning mount and a starter kit of card
types and flows; `fields.workKind` names the kit), `bot` (the bot family; `fields.botPlatforms` and
`fields.botKit` name it), `documents` (the text of document files read, PDF files written; implies
`files`), `media` (sound and video files worked on, pictures resized; implies `files`, and needs programs its
environment carries) — a wire value appended in order, never renamed or removed, carried on
`StackRef.grants` and the project's `fields.capabilities.grants`. Each key's flag in `StackCapabilities`
(`files?`, `integration?`, `machineAuth?`, `publicDocument?`, `payment?`, `planning?`, `bot?`,
`documents?`, `media?`) is optional and absent reads as off, so a record from before a key serializes as it did; the work-management cases
turn `planning` on, the bot cases `bot`. What a key installs is the library's grant table (`/stacks`).
A design's `capabilities` (`WorkcardCapabilityNeed { key, kind: a grant key | library, quote, purpose,
side, system? (the outside system an `integration` need signs in to), units?, hops? (the flow steps that need it, `F1#2`),
criteria? (the ids that stay unmet while it is open) }`, `WorkcardCapabilityGrant { need, source: stack | owlmeans | npm |
own-code, capability?, packages, status, reason? }` — `own-code` names no package: the card writes it)
are read through `workcardCapabilitiesHelper` — `capabilitiesOf` (total),
`grantKeysOf` (given statuses `planned`, `installed` by default, in key order), `refusedNeedsOf`,
`blockedNeedsOf`, `unionGrantKeys`. A need's quote is the card's own words, and no count bounds the
needs (`WORKCARD_CAPABILITY_NEEDS_MAX` stays exported, deprecated and applied nowhere). A kind the blueprint already
holds is no need, except one that works only on a value the application's owner gives (`model`, `agents`, `integration`):
it is recorded with a `stack` grant `installed` and no package, so the owner is asked for the value. Status
`blocked` is an OPEN need — nothing met it yet (no package fits, an install failed, research did not
settle): a gap and a question to the person, never a silent drop; `refused` is recorded only for the
person's acceptance of a refusal, and the piece then answers a clear refusal instead of a fake. A need
is blocked while some grant for it is `blocked` and none is `planned` or `installed`. `workcardLongWorkHelper`
(`design/long-work.ts`) reads whether a REQUEST waits for a language model: `requestStepsOf(design)` — the flow steps a
`model` / `agents` need names that are a person's call with no worker's step to do the work — and `unplacedNeedsOf(design)`,
such needs that name no step. A card design's `runtime.bot?.handlers` (`WorkcardDesignBotHandler {
name, purpose, trigger: 'keywords' | 'all' | 'command' | 'addressed', command?, actions:
BotKitAction[], agent?, records? }`) is read only through `workcardRuntimeHelper.botHandlersOf(runtime)`,
total (`[]` without the block); `needsRuntime` stays about the queue, the worker and agents.
A job the broker runs on its own carries `WorkcardDesignJob.schedule` (`StoryDesignJobSchedule { cron?,
every?, tz?, immediately? }` — the queue's `declareSchedule` fields, `cron` standing for its `pattern`,
a property name a provider hides): exactly one of `cron` (five fields, read in the IANA zone `tz`,
which it requires) and `every` (milliseconds, no `tz`); `immediately` only with `cron`. Such a job has
no endpoint producer — its schedule is the producer and its run carries no record id. Every reader asks
`jobScheduleHelper.scheduleOf(job)` (or `.isScheduled`), which answers only a valid schedule: a job whose
schedule fails `problemsOf` is an endpoint's to enqueue. `WorkcardDesignSchema` holds the shape
(`CRON_SHAPE`, one-of under `if`, so `null` passes); the helper checks the values. A job whose record the
PLANNING mount stores, or an own record whose every write it follows — no endpoint of the application writes it,
so none can enqueue — carries `WorkcardDesignJob.trigger` (`WorkcardDesignJobTrigger { type, on: JobTriggerOn,
status? }`, `type` = a planning schema `app:<entity>` or an own record's resource alias `<entity>`): `create` (a
record of the type is created), `status` (a record moves INTO `status`, which it requires) or `revision` (a planning
document gets a new body revision); never a field update, which a processor's write-back would answer with its own
job again. The trigger carries NO kind: the engine reads the representation from the type catalogue when it writes
the producer and keeps `on` to what that representation offers (`@owlmeans/viable` `recordAccessHelper`). Its
producer is the target's planning producer chain (`sources/backend/src/planning/producers.ts`, an `after` commit
hook) for a planning record, the record producers (`sources/backend/src/lib/record-producers.ts`) for an own
record. Every reader asks `jobTriggerHelper.triggerOf(job)` (or `.isTriggered`), which answers only a valid trigger
(the type `JOB_TRIGGER_TYPE`, a status only with `status`); a broken one reads as none — the job is an endpoint's.
`WorkcardDesignSchema` holds the shape. A
`keywords` handler matches the message against the product's own keyword-group records, the type
named in `records` (which also names the records an `intake` handler writes). `WorkcardDesignSchema` declares the block, so a design that
carries one is not refused. `TemplateLayer.seeds` names blueprint seed directories under the overlay's `.cases/`, copied
over the staged tree in order (names, never paths; a variant lists its base seed first). What a blueprint MEANS (`BLUEPRINTS`,
`applyBlueprint`, `applyStackPatch` / `freezeStack`, the
classification schema) lives in `@owlmeans/viable` (`/stacks`, `/blueprints`); that table
is `Record<Blueprint, …>`, so a new member fails to compile there until it has a row.

`src/skills/` holds two enums: `ViableSkill` (prompt-skill aliases) and `ViablePersona`, named by
a `Stack`'s `framework.skills` / `packages.skills` / `personaSkills`. The catalogue (`VIABLE_SKILLS`,
`SKILL_ORDER`, `FRAMEWORK_OWNED_SKILLS` / `skillsForStack`, `VIABLE_PERSONAS`) lives in
`@owlmeans/viable` (`/personas-and-skills`). A new member is half a change: `SKILL_ORDER` and
`VIABLE_PERSONAS` fail to compile without it, but `VIABLE_SKILLS` is a list and the prompt service
skips an unresolved alias — a missing body is a rule no model receives.

## Closed sets that mean something

- **`ProjectArea`** — the four KINDS of audience (guest, user, admin, operator) and the keys of the
  four standard areas (`/`, `/frontoffice`, `/admin`, `/backoffice`). A product's own roles map onto
  `user` or `operator`; there is no fifth kind. `AREA_PATHS`, `AREA_ACCESS` and `AREA_TIER` are total
  over it (`/target-areas`). A custom area is an instance of a kind under its own key (below).
- **`PermissionDefault`** — `none` / `user` / `member` / `owner`, the default class of a generated
  permission (the IAM's `IamDefaultClass` values, `/iam`): evaluated when claims are issued, never
  copied onto rows; `member` / `owner` are the organization being acted in, so they apply only to
  an organization-bound permission.
- **`AccessBlock`** — a model writes `permissions` (`<resource>--<action>`, optionally
  `@<routeParam>`), `level` and `defaultEnabledPermissions?` (the subset safe for every signed-in
  user). CODE writes `defaults` (`PermissionDefault` per permission name, keyed with the `@` selector
  stripped) and `entityScoped` from the tenancy and the area, and empties
  `defaultEnabledPermissions` in a tenanted area. `AccessBlockSchema` declares only the model keys
  and is pinned byte for byte (`tests/access-schema.spec.ts`); widening it changes every access
  prompt. Per-record kinds and their three names (`<kind>--view` / `--modify` / `--create`) are
  declared by the library's access policy (`/target-tenancy`).
- **`TargetLayout` + `TARGET_LAYOUTS`** — the integrity manifest is PER LAYOUT. A volume never
  migrates, so a legacy-layout (v1) project stays on its tree and must verify **clean**;
  `TARGET_INTEGRITY_FILES` is the union over layouts, so a caller has both probes before it knows
  its tree, and an absent layout reads as the CURRENT one (`/workload-integrity`).
- **`SubProject`** — a ROLE vocabulary mapped per layout (`ROLE_DIRS`), never joined onto a path.
  Both generations arrive on the wire, so the enum stays total over what any live agent sends, and
  no role but `Common` resolves to the `common` directory.
- **`ConversionStage`** — advanced only through `conversionStageHelper.stageAfter` / `.canEnter` / `.decisionFor`; a
  transition computed at a call site re-enters a stage already paid for.
- **`ModerationCategory`** — a wire contract with eight languages of wording behind it; the policy
  refuses only `brand-impersonation`, the other three stay as wire values, and no value is ever
  added, removed or renamed. `category` is a free string in every model-facing schema.
- **`ModelRole`** — mirrors `@owlmeans/viable`'s `ChatModelPurpose` value-for-value, and every role
  has a power class in `MODEL_TIER_ROLES` (`tests/model-tier.spec.ts`). The plan-agent roles —
  `slice-coder`, `test-author`, `e2e-author`, `explorer`, `judge` (a different model from the
  coder's), `restorer`, `flow-architect` — are `Strong`; `research-agent`, the read-only research
  sub-agent, is `Cheap`.

## The conversion vocabulary is shared by three executors

The census, listing and relocation commands have three implementations — the SDK's local executor,
the publisher's file helper, the library's in-process helper — so whatever they could disagree
about is a constant HERE: `CENSUS_SKIP_DIRS` (`node_modules`, `.git` — never `dist`/`build`/`.next`,
which an origin may keep sources in), `SOURCE_LIST_EXCLUSIONS` (the metadata directories plus
`CONVERTED_ORIGIN_DIR`), `BINARY_PROBE_BYTES`, `CENSUS_MAX_HEAD_BYTES`, `RELOCATE_ALWAYS_KEEP`. The
one allowed difference is stated: the platform's two keep what a volume it owns must not lose, the
SDK's keeps what a DEVELOPER owns (`.viable`, the two `.env` files).

`PlatformFlow` is CLOSED — account lifecycle only (sign-up, sign-in, sign-out, verify-email,
recover-account). It is the one way a census flow may leave a conversion's story list, so a member
that names user management (inviting, roles, blocking) would let an origin's admin area be dropped.

`docs/conversion/` is addressed only through the path builders (`CONVERSION_*_FILE`,
`conversionDocHelper.conversionWorkcardDoc`, `.conversionSeedDoc`, `.conversionSummaryDoc`) — the purge reads them back, and a path spelled at a
call site is a file the purge leaves behind.

**`FileSummary` is one origin file read WHOLE**: `path` (origin-relative), `hash` (sha256 of the
content — the per-file resume guard), `chars`, `lines`, `role`, `summary`, `exports`,
`declarations`, `routes[{method, path, handler, guards, line}]`,
`schemas[{name, line, fields[{name, type, required, enum?, default?, ref?}]}]`,
`ui[{component, line, routeParams, inputs}]`, `imports` (an origin path where the import resolves,
the specifier otherwise), `tenancySignals[{signal, line}]`, and `failed` when no model summary could
be written. Every `line` is 1-based in the whole file. They are stored one document per top-level
package under `CONVERSION_SUMMARY_DIR`; the `CONVERSION_SUMMARY_ROOT` document's `packages` names
the whole set (`SummaryDocMeta`: `package`, `packages`, `planned`, `skipped`, `entries`). Behaviour
— windows, packing, the guards, the purge — is the converter's (`/converter`).

**`OriginTypeSpec` is one type of the origin**, assembled by the converter with no model
from the summaries' schemas: `name` (PascalCase), `entity` (kebab key), `label`, `attributes[{name,
type, required, default?, closed?, list?, ref?}]` (`type` a scalar — `string`, `number`, `boolean`,
`date`, `object` — or another origin type's name; `ref` the type whose id it holds), `relations[{to,
key, cardinality}]`, `definition?` (`OriginDefinition`: card-type, flow, status, transition, field —
what a work-management target keeps as planning definitions), `representation?`
(`OriginTypeRepresentation`: `record` stored on its own, `value` kept inside another, `view` only
answered — by the summaries' evidence; a converted catalogue never stores a value or a view; absent
in a document assembled before it, read back only when it is one of the three) and `proofs`. `OriginDefinitionFacts`
is what a converted target's definition editors must offer — field kinds with their
`OriginFieldSchema`, icon/tone, the `app` properties, status categories with their
`IntrinsicStatus`, initial and moves, the container (`projectFlows`) and the record of work (base
fields, `linked`, `numbered`). Both live in `docs/conversion/types.md`: the frontmatter carries the
types WITHOUT proofs, `definitions`, and the proofs in its `origin` list (each with its `type` —
what a purge drops); `originTypesHelper.recordOf(data)` is the ONE reading of it, checked field by
field (a malformed type dropped alone, malformed definitions read as none), for the converter's
store and the story checks alike. The mapping itself is `@owlmeans/viable`'s (`planningOriginHelper`).

## The inquiry vocabulary is a deliberate COPY; the ceiling is not

`ConnectInquiryKind` / `InquiryPayload` / `InquiryAnswerPayload` mirror `@owlmeans/llm-common`'s
`Inquiry` family under other names, so both import into one file and the API services stay free of
the model runtime. Values are byte-identical (the platform's mapper is a widening; a test pins it),
as `ModelTask` is with `DelegatedTask`.

The CEILING exists once: `CONNECT_INQUIRY_MAX_TEXT` equals `DEFAULT_INQUIRY_ANSWER_CHARS`, and
`./convert`'s `INQUIRY_STATE_TEXT_CHARS` (what a pipeline STATE keeps of an answer; the rest goes
to `docs/conversion/inquiries.md`) equals its namesake there. Two ceilings for one value truncate
silently at the smaller; never introduce a local cap.

## Errors: declared here, phrased where they are read

`ConnectError` and its family (`ConnectSessionNotFound`, `ConnectSessionGone`, `ConnectOpTimeout`,
`ConnectOpRefused`, `LocalSlotUnsupported`, `ConnectOpUnknown`, `ConnectMaterialUnknown`
(`material-unknown:<path>` — no usable material at that path), `ConnectCallLost` (`call-lost:<callId>`
— a collected call's outcome was never recorded), `ConnectOutOfCredits`,
`ConnectConsentRequired`, `ConnectConfirmationRequired`) are `ResilientError` classes with
`viable-connect:` markers. The three refusals a connector phrases for a person pack their fields
into the message (only `type` and `message` survive a marshal), are built with `static encode(...)`
and rebuilt in `finalizeUnmarshal()`:

- `ConnectOutOfCredits` — `out-of-credits:<gate>:<requiredUsd>:<balanceUsd>:<encodeURIComponent(topUpUrl)>`;
- `ConnectConsentRequired` — `consent-required:<gate>:<deadline epoch ms | 0>:<encodeURIComponent(consentUrl)>`
  (`0` = unknown; epoch ms and the URL last because ISO dates and URLs contain colons). It is the
  connector's face of the EU spend consent (`PerformanceConsentRequired` on the web, `/payment`):
  only a PERSON gives it, in the browser at `consentUrl`;
- `ConnectConfirmationRequired` — `confirmation-required:<action>:<cap>:<spent>:<estimate>:<fromAllowance>:<fromCreditLimits>:<moneyUsd>`,
  `encode(fields: ConnectConfirmation)` and its inverse `decode(packed)` (an unreadable number reads
  back as `0`, never `NaN`). A conversion verb (`action`: `convert-start` / `convert-proceed`) would
  use the plan's conversion or spend credits: `cap` and `spent` are the conversion limit and what the
  conversion used of it (`0` with no plan unit), `estimate` the stage's, split into `fromAllowance`
  and `fromCreditLimits` (credits) and `moneyUsd` (topped-up credits, the only money figure). A person
  agrees in the CONVERSATION and the caller repeats the call with `confirm: true`.

`ConnectSessionGone` is registered FATAL on the agent side: the step fails as an OUTCOME, so the
run row records where it stopped and `pipeline.resume` picks it up when a connector returns.

The project and card refusals — `ProjectNotFound`, `ProjectPermissionError`,
`ProjectWorkcardNotFound`, `ProjectWorkcardMissconfigured`, `ProjectAgentOccupied` and their bases
(`ProjectResourceError`, `ProjectWorkcardError`, `ProjectError`, `ProjectAgentError`) — are declared
here because the viable planning plugin throws them from a process-neutral package. Type names and
`viable-project:` markers are wire contracts. The platform re-exports the family and never
redeclares a base: unmarshalling is by type name with the last registration winning, so a second
declaration breaks `instanceof`.

Every refusal declares its HTTP status on its leaf class (`/error`); `tests/error-status.spec.ts`
refuses an exported class whose status was not decided:

| Status | Classes |
|---|---|
| 402 | `ConnectOutOfCredits` |
| 428 | `ConnectConsentRequired`, `ConnectConfirmationRequired` |
| 400 | `WorkcardBatchEmpty` (the selection holds no card the batch may start — planned or designed) |
| 404 | `ProjectNotFound`, `ProjectWorkcardNotFound`, `ConnectSessionNotFound`, `ConnectOpUnknown`, `ConnectMaterialUnknown` |
| 409 | `ProjectAgentOccupied`, `ProjectWorkcardMissconfigured`, `ConnectSessionGone` (no connector attached), `LocalSlotUnsupported`, `AgentNotRunning`, `WorkcardBatchActive` |
| 410 | `ConnectCallLost` (the outcome is gone, not late) |
| 422 | `ConnectOpRefused` |
| none (500) | the bases, `ConnectOpTimeout` (a peer's fault), `ProjectPermissionError` (never thrown; a permission refusal extends `AuthForbidden`) |

The platform's other refusals (conversion, moderation, reserved names, integrity) are declared in
the product repo, so a consumer matches them by MARKER: `@owlmeans/viable-sdk`'s `REFUSALS` map and
the manager's `useErrorPhrase` read the same substrings. A marker change changes both readers.

## Tests

`bun test ./tests` — offline. The verification and document specs are listed in their parts.

| File | Pins |
|---|---|
| `planning.spec.ts` | the two flows and transition tables, type declarations, slots (the `requirements` slot on both cards), code policies, reserved types outside `cardTypes`, field schemas (null optionals, refused strays and closed-set values, no `converterLlmMode`, the closed `workMode`), landing fields and sentence, the tenancy decision, the work kind and bounded blueprint quote, the bot platforms and kit, card helpers, the `follows` anchor, refusal type names after a marshal |
| `tenancy.spec.ts` | `NO_TENANCY` frozen, `tenancyHelper.tenancyOf` defaults and the literal-`true` rule, `.tenantedArea` |
| `access-schema.spec.ts` | the model-facing access schema: model keys only, byte-identical |
| `scaffold.spec.ts` | old- and new-shape plans passing the schema and slot, `null` optionals, no `minItems`, closed anchors/slots, the landing helpers |
| `app-blueprints.spec.ts` | the levels in force, the empty entry, keys-only references, normalizing, the digest, renaming; the closed schema and the cards that carry the field |
| `blueprint.spec.ts` · `branding.spec.ts` | `landingGatePreferenceOf` defaults, the bot blueprints, kits, kit actions and re-exported platforms · the build env and metadata vocabulary |
| `connect-entrypoints.spec.ts` · `connect-convert.spec.ts` | every route's method and path, aliases = `connectRef`, the paid kinds on the delegated session, the two preference writes and the credit switch alone, the account inference/token/privacy/intent routes and their closed bodies, the configuration routes and their closed bodies, the git and GitHub routes under the base with no paid gate and no completion route and their closed bodies, the production routes under the base each with its own paid kind, no secret or run verb, and their closed bodies, the IAM routes' count and addresses, the scope query, the account branding routes, no socket or story route, the create body's `sessionId`, branding body, the kit routes and their closed shapes, the collect route under the base and its timing constants, the pending/params/query/result shapes, the three feed routes (owned base / account base, GET, no paid gate, no socket) and the feed query shapes · conversion routes, the create body's `sessionId`, the start's body and both verbs' `confirm`, an unknown executor kind accepted |
| `connect-client.spec.ts` | the header's parse/format (legacy, other with raw, dropped version), the no-inference set, `client.identify` GET under the base with no gate, the barrel exports, the session record's optional `client` and the open body closed to one |
| `iam-console.spec.ts` | the owner-console schemas (one subject, closed bodies, `null` in nullable enums, `mode: inherit` on a revoke and — deliberately — on a grant body, the `inherit`/`bundle` values), the 22 `connect.iam` routes under the base with no paid gate, the customer-wide listing under the account base, POST writes with `scope` in the body and reads with it in the query, the connector's IAM params |
| `convert.spec.ts` | the three structural walks over the barrel, nullable enums under Ajv, census classifiers, stage transitions, every document path (summaries included) under `CONVERSION_DIR` |
| `schedule.spec.ts` | cron fields, IANA zones, the one-of rules, `scheduleOf` answering only a valid schedule, the design schema on a job's schedule |
| `trigger.spec.ts` | `triggerOf` answering only a valid record trigger (`app:` schema or resource alias, `create`, `revision`, `status` with its status), the design schema on a job's trigger |
| `design-edit.spec.ts` | `validateEdit`: every problem kind, a built card's renamed path, the moderated texts |
| `design.spec.ts` | the design aggregate, staleness ranking (the requirements hash included), schema refusals, a runtime's bot handlers (schema — `keywords`, never `rules` — and `botHandlersOf`), `workcardDesignHelper.userStoryOfDesign` |
| `requirements.spec.ts` | id order, the card's exact shape and scope stripping, sections 5–9 and retained markers, slices and frontmatter, `docs/requirements.md`, digest stability, requested-story placement / dedupe / the default cap and the `cap` option, the document schema |
| `requirements-reconcile.spec.ts` | `reconcileIds` — exact quotes first, whole-word containment as the fallback (a quote that grew or shrank; the largest share first, a fragment under ⅓ new), prefixes never crossed, withdrawn and reserved ids never reused; `card` with `{ emphasis }`; the analysis constants (deprecated caps kept) |
| `capabilities.spec.ts` · `capability-blocked.spec.ts` · `capability-kit-grants.spec.ts` | grant keys as wire values in order, optional stack flags, a design's needs and grants (`grantKeysOf`, `refusedNeedsOf`, `blockedNeedsOf`, `unionGrantKeys`), the `blocked` status never counted as given, the deprecated needs clamp, the `planning` and `bot` keys after `payment`, the project's recorded grants |
| `error-status.spec.ts` · `connect-errors.spec.ts` | declared statuses through a marshal · packed refusal fields fresh and after a round trip, the confirmation's `decode` |
| `intent.spec.ts` | the four declarations without guards, schema cases incl. crafted refs, the flow walk and `flowLandingOf(context).suspendFlow` payload, error statuses |
| `presentation.spec.ts` | the agent-output classifier (`/agent-presentation`), a hybrid step's rounds as loop activity |
| `attempts.spec.ts` · `gap-text.spec.ts` · `text-utils.spec.ts` | the retry log: targets, ids, bounds, circles, when a target closes, a reset · a gap's four texts and its groups · `textUtils.clip` |
| `materials.spec.ts` | the materials vocabulary, paths, keep list and limits (the shared binary ceiling), the record and entry schemas, the index document's determinism, round trip and total parse, relevance, `ReadBinaryFile` in the payload schema with its deadline and timeout |
| `materials-batch.spec.ts` · `connect-batches.spec.ts` | the batch vocabulary, limits and policies per kind, the helper's names and refusals, reserved prefixes, the batch schemas · the batch, card-materials and with-materials routes (method, path, aliases = `connectRef`, closed bodies) |
| `references.spec.ts` | the references vocabulary, link budget and policy, path helper, `references.json` schema, parse, render and budget, fetched-file provenance, the scan (URLs; research cues and negatives in all eight languages), the researcher role, the index's generated-documents section (today's bytes without it) |
| `batch.spec.ts` | the batch and stop vocabularies, every batch schema compiling and in the barrel, the closed view, the three refusals' markers, class and status through a marshal (the stop/steer/batch routes and bodies are in `connect-entrypoints.spec.ts`) |

## Depends On

- `@owlmeans/planning` — the workcard contracts the planning module declares over
- `@owlmeans/resource` — the `ResourceError` base of the project refusals
- `@owlmeans/entrypoint`, `@owlmeans/route` — the entrypoint declarations
- `@owlmeans/error` — the `Connect*` error family
- `@owlmeans/iam` — the owner console's IAM vocabulary `./iam-console` re-exports (public, runtime-light:
  `auth`, `context`, `entrypoint`, `error`, `oidc`, `route`); `@owlmeans/auth-common` — `ENTITY_SLUG_PATTERN`
- `@owlmeans/llm-common` — `ExecutionEffort`/`ExecutionLevel`, `LlmPurpose`, the spectator
  contracts, and the inquiry ceilings this package's copies are pinned to
- `@owlmeans/agent-common` — the run and pipeline contracts (re-exported `AgentRunStatus`)
- `@owlmeans/flow`, `@owlmeans/auth`, `@owlmeans/context` — `./intent` only: `ShallowFlow`, the
  `DISPATCHER` and `HOME` aliases its flow steps address

## Related

- [[viable-sdk]] · `@owlmeans/viable-mcp` (closed-source) — the connector SDK written against these contracts, and its npx
  stdio server
- [[flow]] · [[client-flow]] — the model `intentFlow` is walked with, and `flowLandingOf(context).suspendFlow`
- [[inquiry]] · [[llm-common]] — the primitive `InquiryPayload` mirrors; the model runtime's contracts
- [[planning]] — the workcard model the planning module builds on
- DOMAIN meaning lives downstream (`target-areas`, `target-tenancy`, `scaffolding`,
  `workload-integrity`, `viable-metadata`, `converter`); this skill owns the CONTRACT — how a name
  is declared and what refuses it.

## Installed stack discovery contract

`StackCatalogue` is the public JSON DTO for a registry read — released, so its keys keep the older
spelling: `version` 1, `defaultBlueprintId` and `blueprints` (the stacks). Each stack carries its
descriptors and complete resolved blueprints (`cases`); each blueprint carries capabilities, tenancy, its
supported cases (`categories`), an optional `categoryKind` (`work`, `game` or `bot` — which kind of case
list it is), optional planningResources and, for a bot blueprint, optional `botPlatforms` (the supported
platform ids, in the order the deployment offers them — no enum names them). Case
ids, aliases and record names are data, not permission scopes. The signed agent registry produces
the catalogue; Common declares no private viable-agent runtime dependency.

`connectProtocols` declares account.blueprints at authenticated GET `/connect/account/blueprints`.
It uses the account gate as a separate root, without a project ownership parameter or payment gate.
`connectRef.account.blueprints` is the matching SDK reference. This model-free read works before
project creation. Both MCP transports reuse the SDK's `describe_blueprints` tool.

## Parts

| Part | Load it when |
|---|---|
| [work-documents](parts/work-documents.md) | reading or writing a card's documents: their categories and versions, acceptance flows and criteria, their ids and build order, a test or run report, a design's flow contract or type attributes |
| [gaps-and-outcome](parts/gaps-and-outcome.md) | reading a criterion's status; writing, wording or answering a gap; recording or reading the agent's tries; a run or card outcome, an unavailability record |
| [creation-ledger](parts/creation-ledger.md) | the creation plan or mode before confirm, requirement decisions, the requirement ledger and its gates G1–G3, `mergeDecisions` |
| [verification](parts/verification.md) | composing, running or reading a target's tests on any host: check jobs, the test stack, browser sessions, the test environment, the report status rule, criteria tags, test identities, the port plan, the test tree and its integrity rules |
| [materials](parts/materials.md) | touching files or references (links, online research, package skills) attached to a new project, or the batches a work card, a request or a steering message carry: their record, the `docs/materials/index.md` catalogue, `references.json`, the `links/` prefix, the reference scan, the placement directories, the limits per kind |
| [material-references](parts/material-references.md) | links, online research or npm package references of a new project: the links budget and policy, the `links/` prefix, `references.json`, provenance, the reference scan and its research cues, generated documents, the connector's reference routes |
