---
name: viable-sdk
description: How to use @owlmeans/viable-sdk, the connector SDK an external coding agent drives the OwlMeans Viable platform with — the token-authenticated client context and its client header, the two host kinds and their tool catalogue (story tools, the `cards` group with `design_card` / `card_design`, the triaged `modify_project` and its card proposals, `confirm_project`'s `implement`, the structure step's `project_structure` / `update_project_structure` / `accept_project_structure`, the app-change tools), the session loop and its model-task envelope, the extension and profile seams (listing profiles), and the local slot executor — slot commands, check jobs (test levels, diagnostics), the hermetic test stack, port blocks, the child-environment allow-list, local run. Auto-invoked when building or changing a connector, an MCP host, a connector tool, a tool profile, the task envelope, or anything that executes platform slot commands, tests or a test stack on a developer's machine.
user-invocable: false
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/viable-sdk

**Layer:** Tooling (Node/Bun; not a browser or React package)
**Install:** `"@owlmeans/viable-sdk": "^0.2.8"` in `dependencies`
**Subpaths:** `.` · `./executor` · `./test-host` · `./source-host` · `./run` · `./tools` · `./task`
**Contracts:** `@owlmeans/viable-common` (`./connect`, `./slot`, `./integrity`, and the planning
vocabulary — the work-card types and their one flow) and `@owlmeans/planning` (the planning protocol tree
and facade) — every name on the wire is declared there, so the SDK and the platform cannot spell one
differently.

Everything a coding agent needs in order to drive the platform: authenticate with one access token,
attach a session to a project, execute the platform's slot commands against a directory on this
machine, deliver its model calls to the parent agent, and run the generated application locally.
`@owlmeans/viable-mcp` is one host built on it.

## Key Exports

| Export | Description |
|--------|-------------|
| `makeSdkContext({ apiUrl, token, service?, timeout?, llm?, client?, onRejected? })` | A client context authenticated by one token — a literal or a thunk — with the connector protocols and the planning tree bound, the planning client registered (`timeout` is its HTTP deadline) and the call-collect transport in front of the API client (`llm: ConnectLlm.Local` turns collection on; `client` is the edition every request names, `sdk` when absent); its process's log goes to stderr (`cfg.log.stream`) |
| `createCallCollectTransport({ delegated, client? })` → `CallCollectTransport` (`.client` — the header value) · `appendCallCollectTransport(context, opts)` · `CallCollectOptions` · `CollectedCall` | The context's HTTP transport (`transport:http`): request now, collect later in the delegated mode |
| `makeRemoteConnectorApi(context, { timeout? })` · `RemoteConnectorOptions` | `ConnectorApi` over HTTP; its `planning` is the context's planning client facade; `timeout` bounds every request but the session verbs' (one request — a collected call's hops carry their own) |
| `openSession(opts)` → `SessionRuntime` (`nextTask(waitMs, signal?)`, `taskAvailable(waitMs, signal?)`, …) | One attached session: the pull loop, the serial worker, the task queue, `stats`; `modelTasks: false` refuses model tasks instead of queueing them |
| `createInflightCalls()` → `InflightCalls` · `makeHandoverHelper(deps)` → `HandoverHelper` (`run`/`contain`/`collect`/`report`/`pending`) | The delegated mode's handover: the calls still running after their tool answered, and how a blocked tool answers with its model task |
| `makeTaskEnvelopeModel(task)` — `.renderTaskEnvelope({ harness })` · `.parseTaskResult(raw)` | What the parent agent is told; what its answer is checked against |
| `makeModelTaskDriver({ models })` · `TaskDriver` | A reference parent agent backed by a chat model (tests, CLIs) |
| `ToolHost.extensions` · `EXTENSION_TOOLS` | Tools the hosting process adds beyond the catalogue (the agent-setup pair `describe_harness` / `install_harness` is one such extension, shipped outside this package); listed, filtered by their own `availability` and registered like the catalogue's own |
| `catalogue` · `catalogueHelper` (`.visibleTools(host)` · `.toolByName`) · `registerCatalogue(server, deps)` · `serverInstructions({ host })` · `instructionsHelper.compose(host, { namesOf?, recommend? })` | The tools, how they reach an MCP server, and the base instructions a profile composes its own from |
| `ToolProfile` (`ToolSplit`, `ToolSplitVariant`, `ToolPresentation`, `ToolProfileText`) · `makeToolProfileModel(profile?)` (`apply`/`namesOf`/`presentationOf`/`answer`/`text`) · `makeListingProfile(opts)` · `listingProfile` · `claudeListingProfile` · `openaiListingProfile` · `localPluginProfile` · `LISTING_HIDDEN` | The profile seam and the listing profiles (below) |
| `READ_ONLY` · `WRITE` · `IDEMPOTENT_WRITE` · `DESTRUCTIVE` | The public annotation presets, from the root and `./tools` |
| `statusTextHelper` — `.renderProjectStatus`, `.renderStoryStatus(status, { landing? })`, `.renderPipelineStatus`, `.renderBatchStatus`, `.renderClient(view)`, `.conversionNext` | Domain status as concise lines ending in the next valid action |
| `controlToolHelper` — `.stopNeedsConfirm`, `.unconfirmedStop`, `.unconfirmedCancel`, `.renderStop`, `.renderSteer`, `.renderCancel` | The agent controls' words: what a stop rolls back, what a steering message does |
| `storyHelper` — `.resolveStory(deps, projectId, ref)` · `.storyQuery(projectId, filter?)` · `.renderStories(items, page, total)` · `.isLandingStory(card)`; `STORY_ORDER` · `LANDING_MARK` · `LANDING_NOTE` | The story tools' reading of planning cards |
| `PROJECT_SETTINGS` · `settingsHelper` — `.projectSettingOf(key)` · `.settingsPatch(args)` · `.renderProjectSettings(projectId, settings)` · `.settingsReach(target)` | The project-settings tools: each setting's label and rule, the patch a call asks for, the rendering |
| `PLATFORM_CATALOGUE` (`pipelines`, `features`, `capabilities`) · `renderPlatform(catalogue, host)` · `GENERATED_SUMMARY` | What `describe_platform` renders, and the one-sentence product summary `describe_capabilities` ends with |
| `ToolHostKind` (`Stdio`/`Http`) · `ToolHost` (`client?`, `profile?` beside `extensions?`) · `ToolDeps` (`detach?`, `release?`, `inflight?` beside `attach`) · `ToolAnnotations` · `toolHostHelper` (`anyHost`/`localTarget`/`cloudTarget`/`withExecutor`/`delegatedLlm`/`sessionCapable`/`performsModelTasks`/`readsDisk`/`uploadsMaterials`) | The host description and the availability predicates |
| `materialsToolHelper` (`inputsOf`/`precheck`/`send`/`renderOutcomes`/`renderCatalogue`/`renderText`/`reasonPhrase`) · `MaterialOutcome` · `MaterialsUploadOptions` | A new project's files: the disk read, the precheck against `MATERIALS_UPLOAD_POLICY`, the send-and-seal, the words |
| `batchesToolHelper` (`prepare`/`send`/`renderOutcomes`/`renderBatch`/`pathOf`/`fileOf`) | The files of a work card, a request or a steering message (a batch): the precheck against the kind's policy, send then seal, the card batch's rendering — part [materials](parts/materials.md) |
| `./executor`: `makeLocalSlotExecutor(dir, { log?, ports?, tests? })` (`LocalPortOptions`, `LocalTestOptions`), `createLocalFileHelper` (the publisher's file commands, `writeBinaryFile`/`readBinaryFile` and the source commands included), `createLocalShellHelper(files, subproject?, { ports? })` (`buildWeb(app?, env?)` beside the slot commands), `makeLocalGitHelper(dir).dispatchGitCommand`, `integrityHelper` (`verifyTarget`/`collectTargetFiles`/`readTargetFiles`/`forgetIntegrity`), `makeLayoutHelper(dir)` (`targetPaths`/`apps`/`apiPath(app?)`/`webPath(app?)`/`workerPath`), `makeTargetEnvHelper(dir, { ports? })` (`backendEnv(app?)`/`frontendEnv(app?)`), `healthHelper` (`classifyTargetHealth`/`readTargetHealth`), `runBootCheck`, `confineToProject`, `spawnHelper` (`reclaimPort`, `killGroupAndWait`/`killPidGroupAndWait`, …), `childEnvHelper` (`compose`/`composeCommand`) · `TEST_CHILD_ENV_KEYS` · `TEST_CHILD_ENV_PREFIXES` · `TEST_CHILD_ENV_DENIED` · `CHILD_ENV_REGISTRY_KEYS` | The publisher's workload, on somebody's laptop |
| `./executor` (tests): `makeCheckJobHelper(dir, deps)` · `makeTestStackHelper(dir, deps)` (`LocalTestStackUpArgs`, `TestStackEnv`) · the core `makeCheckJobSupervisor` / `makeTestStackSupervisor` (`CheckJobPorts`, `TestStackPorts`, `TestHostPorts`) · `testRunRegistry` · `makeDetachedRecordUtils` · `checkReportHelper` · `CheckJobError` · `TestStackError` · `CHECK_JOB_MARKER` · `TEST_STACK_MARKER` · `CHECK_JOB_DIR` · `DIAG_JOB_DIR` · `CHECK_JOB_FILES` · `TEST_STACK_DIR` · `TEST_STACK_FILES` · `TEST_CHROMIUM_ARGS` · `TEST_KIT_PRELOAD` · `TEST_STACK_READY_WINDOW` | The check jobs — part [test-commands](parts/test-commands.md); the hermetic test stack — part [test-stack](parts/test-stack.md) |
| `./test-host`: the test commands' core alone (`makeCheckJobSupervisor`, `makeTestStackSupervisor`, their consts and types, `createTestRunRegistry`, `makeDetachedRecordUtils`, `childEnvHelper`) — node built-ins and viable-common only, bundleable | What a host other than the local executor (a slot's publisher) runs the check jobs and the test stack with, on its own ports — part [test-commands](parts/test-commands.md) |
| `./source-host`: `makeSourceToolsHelper({ root, files, list, refused, searchMs? })` (`SourceToolsHelper`, `SourceToolsHost`) · `makeTreeFileHelper({ resolve, escaped })` (`TreeFileHelper`: `within`/`exclusive`/`replace`) — bundleable like `./test-host` | The core of the source commands for the local executor and a slot's publisher alike: a behaviour change goes here, never into a host's copy |
| `./run`: `makeLocalRunHelper(dir, { ports? })` (`runLocal`, `stopLocal`, `localStatus`), `createLocalServer(getWebDir, { apiPort?, apps? })`, `makeRunStateHelper(dir, { ports? })` (`startApi(env?, app?)`/`startWorker`/`restartApi(app?)`, `readRun`/`writeRun`/`clearRun`), `runProcessHelper.stopProcess` | Building and running the generated app locally — every app of a split project on the one web port |
| `makeMarkerHelper(dir)` (`readMarker`/`writeMarker`/`discoverProject`/`isViableTree`) · `makeProjectEnvHelper(dir)` (`readEnv`/`writeEnv`/`envStatus`) · `dotenvHelper.replaceManagedBlock` | The `.viable/connect.json` marker and the managed `.env` block |
| `SdkError`, `SdkAuthError`, `SdkMisconfigured`, `SdkUnsupported` | Registered `ResilientError` classes |
| `ENV_TOKEN`, `ENV_API_URL`, `ENV_MCP_URL`, `ENV_TARGET`, `ENV_LLM`, `ENV_HARNESS`, `ENV_PROJECT_DIR` · `DEFAULT_MCP_URL` · `resolveMcpUrl(values)` · `TOOL_DEADLINE_MS` (45 s) · `HANDOVER_WAIT_MS` (40 s) · `COMMIT_WAIT_MS` (20 s) · `COMMIT_POLL_SEC` · `STORY_PAGE_SIZE` · `NEXT_TASK_WAIT_MS` · `PULL_WAIT_MS` | Configuration and deadlines |

## One credential, and the routes the server declares

`makeSdkContext` registers `makeTokenCarrierGuard` under `DEFAULT_GUARD` and binds the SAME
immutable `connectProtocols({ guard })` tree the server mounts (on the platform's public API host),
so a path or a schema cannot be right on one end and wrong on the other. The planning tree is bound
the same way: `makePlanningProtocols({ base: { alias: 'viable:manager-api:planning', path:
'/planning' }, guards: DEFAULT_GUARD, socketBase: <the /update base> })` — the platform's mount minus
its ownership gate, which is the server's to apply — followed by `appendPlanningClient(context, {
protocols, bind: false, poll: COMMIT_POLL_SEC, timeout: opts.timeout ?? TOOL_DEADLINE_MS, schemas: false })`. The
base alias and path are literals beside the `/update` base for the same reason that one is: they
belong to the platform, and every planning alias and path derives from them. The aliases are this
context's registry keys only; the wire is the path, which is why the platform may register its copy
under aliases of its own. No socket opener is passed, so a commit is awaited by long
poll only, and the schema bundle is not fetched at startup — nothing a tool does reads a flow, and a
server nobody has asked anything yet makes no call. There is deliberately **no second credential path**: a connector that could
fall back to another form of authentication is a connector whose access nobody can revoke by
revoking a token. A literal token that is empty or lacks `CONNECT_TOKEN_PREFIX` is refused locally
(`SdkMisconfigured` / `SdkAuthError`), because a 401 says nothing about which of several plausible
mistakes was made and the answer is always the same one.

**`token` may be a thunk** (`() => string | Promise<string>`), resolved on every request — what a
credential holder (`@owlmeans/cli-auth`) hands over, since it is `''` until a browser sign-in
completes and a real token after, with no reconfiguration. Only a literal is validated eagerly; a
thunk's value is unknown at construction, and an empty one is simply "not signed in". `onRejected`
is passed to the carrier guard and fires when the platform 401s the presented token, which is where
the holder forgets a dead file token (or reports a dead environment one) — see [[auth-token]].

**Every request names its edition — in a header, never in a body.** The call-collect transport
(below) writes `x-viable-client: <kind>[/<version>]` (`connectClientHelper.format`, `viable-common`)
on EVERY request it handles — connector routes and planning alike, every collect hop, in every llm
mode — and drops any other spelling of the header first, so the platform reads exactly one value.
The edition is `SdkContextOptions.client`; a host built on the SDK names itself
(`viable-mcp/<version>`), and a context that names nothing says `sdk`. It is formatted once per
context. A body field would be refused by an older platform (the session open body is closed) and
an older platform ignores an unknown header, so the header is what crosses the version skew. The
version is what the platform's floors read: a client below its edition's design floor (a bare `sdk`
with no version included) is answered in the released work vocabulary — `in-design` as `in-progress`,
`design-failed` as `failed`, `designed` as `planned`, its status filters widened — with nothing added
to any answer. A host names its version so that `design_card` and `card_design` read the statuses they
move a card into. The platform's agreement floor reads the same header: a create from a client at or above it
(npm editions and the SDK from `0.2.8-rc.2`, the hosted editions from `1.1.0`) waits for the person's
`accept_project_structure`; below it the released go-ahead stays.

**The `/mcp` URL is a value the SDK resolves, never one it derives:** `resolveMcpUrl(values)` returns
`values[ENV_MCP_URL]` (`VIABLE_MCP_URL`, empty = unset) else `DEFAULT_MCP_URL`
(`https://api.owlmeans.com/mcp`), trailing slash dropped so a resource URI has one spelling. The
caller passes the already merged environment + `~/.owlmeans` values (environment wins). A deployment's
own resource identifier stays host-derived on the server.

**The context must also declare the platform's `/update` base itself.** The planning commit feed
hangs under that namespace (the SDK never opens it), and a parent an entrypoint registry cannot
resolve fails the **whole context at init** rather than the one call that would have used it — a server that exited at startup
with `Entrypoint viable:manager-api:update:base not found`. It is declared with the path the
platform declares and never binds: it is a namespace, and nothing calls it.

**`cfg.webService` names the API CLIENT, never the backend.** It is the alias the entrypoint handler
looks up with `context.service(...)`, and the only thing registered under it is the `ApiClient` that
`makeClientContext` appends (`web-client`). Naming the backend service there — which is exactly what
`addWebService` does — makes every call fail with `Service <backend> not found` before a request is
sent. The backend belongs in `cfg.services` as an ordinary descriptor marked `default: true`; the
connect routes name no service of their own, so that is the one they resolve to. Its host is `apiUrl`,
the platform's PUBLIC API origin (path-less: the connector tree, planning, `/mcp`, OAuth); its alias
(`service`, default `viable-manager-api`) is a registry key of this context only, never on the wire.

**A POST with nothing to say still sends `{}`.** The client sets no `Content-Type` for an absent
body, and Fastify answers **415 Unsupported Media Type** before the handler runs — an error about
media types for a call whose only fault was having no arguments. `makeRemoteConnectorApi` fills an
empty body for any POST route that was given none; `session.close` is exactly that shape.

## Two hosts, one interface

`ConnectorApi` is an interface because two implementations must stay interchangeable — one calling
the API over HTTP (`makeRemoteConnectorApi`, the npx server) and one calling the platform's own
handlers in process (`makeInProcessConnectorApi` in `viable-public-api`, behind `POST /mcp`). Every
tool is written against it, so a tool cannot accidentally work in only one of the two. Which route
`openSession` calls fixes the mode: the delegated route carries the entitlement gate, so a caller
without the capability is refused at the boundary rather than by a check somewhere inside.

`ConnectorApi` has exactly one member per connector route plus the planning facade — the session
(`openSession`, `closeSession`, `pullOps`, `submitOp`), projects (`project.create` and its references
twin `project.createWithReferences(prompt, target?, sessionId?)`, `project.confirm` and
`project.confirmWithReferences(id, edits)` — same arguments, their own routes — and
`project.confirmImplementation(id, ProjectImplementEdits)` (the edits plus the required `implement`
choice, `connect.project.confirmImplementation`); with the agent controls
`project.stop(id, AgentStopArgs)` → `ConnectAgentLock`, `project.steer(id, { prompt })` → `AgentSteerResult`
and the story batch `project.batch.start(id, { stories? })` / `.get(id)` (`null` when none ran) /
`.cancel(id)` → `WorkcardBatchView` — only the fields named cross the wire), branding (`projectBranding(id, scope?)`,
`saveProjectBranding(id, patch, scope?)`, `setPlatformCredit(id, hidden, scope?)`,
`copyOrganizationBranding(id, scope?)` — a scope sent only when named), the configuration
(`config.get(id, scope?)`, `config.save(id, body, scope?)`, `config.recollect(id)`), the
organization's defaults (`account.branding.get()`, `.save(patch)`, `.backfill()`), the person's
inference preference (`account.llm.get()`, `.set(mode)`) and a project's override
(`project.llm(id)`, `project.setLlm(id, mode | null)` — `null` crosses as `null`), the person's
tokens (`account.tokens.list()`, `.revoke(id)` — never a create), consents
(`account.privacy.status()`, `.withdraw(keys)` — never a grant) and the intent pickup
(`account.intent.pickup(ref)`), story status, a new project's files (`materials.create(body)`,
`.upload(projectId, inputs, opts?)` — `@owlmeans/client-upload` over the tree, its `state` read for the
precheck —, `.remove(projectId, fileId)`, `.seal`, `.draft(projectId, force?)`, `.catalogue`, `.read(projectId,
path)`; the tree has no `open` and no `abort`), files
(`list`, `get(projectId, path)`, `save(projectId, path, content)`, `remove(projectId, path)`,
`meta(projectId, { kind, category? })` — the category sent only when named —, and the started change:
`write?(projectId, path, content)` and `removal?(projectId, path)` → `ConnectFileOperation` (`queued`),
`operation?(projectId, operation, { wait? })` — `wait` sent only when given, the read's HTTP deadline its
hold plus `FILE_OPERATION_HOP_MARGIN_MS` (5 s) — optional, absent on an implementation written before
them), the preview's
`sandbox` (`run`, `restart`, `stop`, `rebuild` → `ConnectSlotView`; `restartApp(projectId, app, { api?, web? })`
→ `ConnectAppsView`, only the sides named), a project's applications (`project.apps(projectId)` →
`ConnectAppsView`), the organization's `slot.list`,
`client()` (how the platform sees this connection, `ConnectClientView`; `null` when an older platform
answers the route 404 — any other failure throws), the triaged request (`project.request(id, prompt)` →
`ConnectRequestView`), work cards (`cards.status(id, cardId)`, `cards.together(id, body)` — only the named
fields —, `cards.plan(id)`, `cards.runAll(id, { assignment })`, `cards.rerun(id, { card, scope })`, `cards.repair?(id, { card })` and
`cards.developOnly?(id, { card })` — optional, absent on an implementation written before them), pipeline state (a child run id's `/` is sent as `%2F`, encoded again by the path — the edge redirects an encoded slash — and read back by the platform), conversion (`create`, `check`, `start(projectId, body?)`, `proceed(projectId, body)`
— the bodies are the route's, `confirm` included —, `status`, `purge`) and inquiry answers. There is
no capability view, no session read or heartbeat, no conversion cancel, no token create and no
consent grant. A member is added together with the route in `connectProtocols` and its
`connectRef` entry — never one without the others. The one exception is `call.collect`: it belongs to
the context's transport (below), which collects a delegated write's outcome under whichever member
made it.

## A SESSION belongs to a host that stays; `toolHostHelper.sessionCapable` is what says so

A session is a connector ATTACHED — a process that drains the project's operations and holds a model
task until its answer comes back. The URL-configured host answers one request and forgets, so
opening one there would claim the project's single connector slot, **supersede the stdio connector
legitimately holding it**, and be abandoned before the first operation was delivered.

So `ensureSession` — what `confirm_project`, `reinitialize_project`, `develop_story`, `start_story_batch`,
`steer_agent`, `reset_story`,
`complete_story`,
`modify_project`, `rename_project` and `resume_pipeline` call before returning their job, every
story write, `update_project_settings`, `set_platform_credit`, `update_project_configuration`,
`recollect_configuration`, `apply_planning_kit`, `write_file` (its content check is a
model call the delegating session performs) and the conversion verbs before their
write, and `answer_question` in the delegated mode before an answer by id resumes a run — opens one
only on a `toolHostHelper.sessionCapable` host. `next_task`/`submit_task_result` are available on
`.performsModelTasks` (delegated **and** session-capable) and nowhere else: in the cloud mode the
platform performs every model call itself, a conversion's included, so there is never a task to
collect. `next_question`/`answer_question` stay on `.sessionCapable` — a person is asked whoever
performs the models. `serverInstructions` reads the same predicates: a parent told to call
`next_task` when the tool is not in its list is a parent that waits for a run nobody will advance.
A host that cannot serve the delegated mode says so in one sentence instead, naming the stdio
connector.

The in-process implementation refuses the four session verbs (`openSession`, `closeSession`,
`pullOps`, `submitOp`) with a message naming `@owlmeans/viable-mcp`, because "unsupported" alone
leaves the reader with nothing to do about it.

## A tool that cannot work in a mode is HIDDEN, not failing

`ToolDefinition.availability` and `catalogueHelper.visibleTools(host)` decide the catalogue a parent actually sees. A
tool a host cannot serve is a tool the parent tries once, is refused, and remembers as broken — so
the list it reads is exactly the set of things that work for it. Predicates (`toolHostHelper`): `anyHost`,
`localTarget`, `cloudTarget`, `withExecutor`, `delegatedLlm`, `sessionCapable`, `performsModelTasks`.

Every catalogue tool but `describe_platform` belongs to EXACTLY ONE `PLATFORM_CATALOGUE.capabilities`
group, and every group carries an `absent` sentence rendered where a host hides it. `serverInstructions`
(for a host without a profile `instructionsHelper.compose(host)`, `tools/instructions.ts`) is the
compact map a parent reads first: the workflow, ONE line naming each capability family by a few
of its tools ("everything the web application does except billing"), the cursor rule of the feeds, the
`confirm: true` set, the browser-only acts (payments and the plan, token creation, giving a marketing
consent or accepting terms, approving a connector, finishing a GitHub authorization) and the mode
rules — and it names NO tool the host hides: the files/preview, git/GitHub and production families and
`file_changes` appear only for a cloud target, the local block says those are the machine's.

## The delegated mode: every model call is the parent's, and a blocked tool hands its task over

`llm=local` is the ONE switch for who performs the platform's model calls. In the delegated mode
every one of them is this session's parent's — project drafting, every content check, story
formatting, every run's calls and a conversion's; in the cloud mode none is. The wording says it in
those terms everywhere it is said (`serverInstructions`, `describe_capabilities`, `describe_platform`,
the `model-tasks` group, `CONVERSION_COST`, `WORKING_RULE`): all or none, nothing in between.

A platform call can therefore stop mid-way for a model call the parent itself must perform — the
very parent blocked on that tool. `registerCatalogue` answers that with the HANDOVER
(`makeHandoverHelper(deps).run`) for every tool except the task/question loop and the tools that
never reach the platform (`HANDOVER_EXEMPT`):

- The call starts and races (i) finishing, (ii) a model task becoming available in the CURRENT
  session's queue (`taskAvailable`, looked for in 1 s slices because a delegated create opens its
  session from inside the call), (iii) `HANDOVER_WAIT_MS`. A finished call answers as it always did.
- A task first: it is taken (`nextTask(0)`; null means another caller was quicker and the race goes
  on) and the tool answers "`<tool>` is NOT finished — the platform is waiting on a model call you
  must perform. Do not call `<tool>` again. Run the task below in a clean subagent at LOW reasoning
  effort, then call submit_task_result {taskId, result}; its reply is `<tool>`'s result, or the next
  model call it waits on." followed by the task exactly as `next_task` renders it.
- Neither: "still running on the platform — call next_task (or read `<status tool>`)".
- The call is never abandoned. It lives in `ToolDeps.inflight` (`createInflightCalls()`, held beside
  the server — never on the session, which reopens whenever the connector moves), keyed by tool name
  + canonical JSON args, so an identical repeat JOINS it. A call some tool still waits on is that
  tool's to answer; once nobody waits it is detached, and `submit_task_result` and `next_task`,
  after their own work, race any detached call settling, the next task and the wait, then report
  every settled call (its text phrased exactly as the wrapper's catch phrases it; each in
  `structuredContent.settled[]`, a refusal marked `isError` there and never on the submit itself).
- **A task travels in BOTH parts.** Every answer that hands over a task (a blocked tool's, `next_task`'s,
  a report naming the next task) carries the whole rendered envelope in `structuredContent.envelope`
  beside `taskId`: a client that shows a tool's structured content in place of its text (Claude Code)
  would otherwise get an id and nothing to perform.
- The cloud mode and the URL host keep the plain deadline path, unchanged.

**A create names an UNATTACHED session.** In the delegated mode `create_project` and
`convert_project`'s create path first open a session with no project (`ToolDeps.detach?()` when one
is attached, then `deps.session()`), send its id as `sessionId` (`ConnectorApi.project.create(prompt,
target?, sessionId?)`, `ConnectConvertCreateBody.sessionId`) — the platform hands the checks it runs
before the card exists to that session's parent — and once the platform answers with project P,
`deps.attach(P); ensureSession(deps, P)`. A host without `detach` sends none while attached
elsewhere. The cloud mode sends none and opens nothing.

**Request now, collect later.** A delegated write may wait on a model call this very parent
performs — create, convert create, confirm, reinit, modify, rename, a settings save, a story create or
update (the platform formats the narrative in its planning `execute`) — for longer than an edge holds
a response open (~100 s). So `makeSdkContext` registers ONE transport (`createCallCollectTransport`,
under `transportAlias('http')`, which every client entrypoint asks for before the API client) in front
of the context's API client — the connector routes and the planning client both go through it, with no
per-method code:

- every NON-GET request of the delegated mode (`llm=local`) — and, in EVERY mode and whatever its method,
  an always-collected call (`ALWAYS_COLLECTED_ALIASES`, `api/consts.local.ts`: `connect.apps.{add,addArea,bindArea}`
  — a short run with its rebuild —, `connect.project.request` — the triage may wait for the preview to
  wake —, `connect.cards.plan`, Run all's proposal: a GET holding one model call of up to three minutes, and
  `connect.project.proposals.accept` — up to eight planning Creates, each a format call)
  — carries `x-viable-call: <randomUUID()>` (`CONNECT_CALL_HEADER`); a request that already names
  one keeps it, so a retry of that request is the same call to the platform; a platform that does not
  defer the route ignores the header and answers held open, as before;
- an answer `{ pending: <that id> }` (202, after the platform's `CONNECT_CALL_ACCEPT_MS` hold) becomes
  `connect.call.collect` long polls (`wait` = `CONNECT_CALL_COLLECT_WAIT_SEC`, HTTP deadline wait +
  10 s), repeated while `pending` (an unheld one — under 1 s — rests 1 s first) until `settled`: its
  `value` and `outcome` resolve the original call exactly as a direct answer would have (the planning
  facade still builds its receipt), its `error` is `ResilientError.ensure`d back into its own class;
  `lost` throws `ConnectCallLost` (phrased in `REFUSALS`: the outcome was lost, read the matching
  status tool before repeating);
- a hop the LINE dropped (a transient transport error, axios's own timeout, an edge 502/503/504) is
  asked again, up to `COLLECT_DROPPED_HOPS` in a row; any other answer — a direct value, a `pending`
  of another id, a refusal, every GET outside the always-collected set, a cloud-mode write outside it —
  passes through untouched.

`collect` is the transport's route, not a `ConnectorApi` member. Every request and collect hop stays
under `TOOL_DEADLINE_MS` (a change of the apps: its first request `APPS_CHANGE_TIMEOUT_MS`, a bound for a
platform that answers no `{ pending }` — the tool answers at its own deadline); nothing caps the call as a whole but the platform's own model-task deadline,
and the handover is unchanged — its in-flight promise simply lasts as long as the collection.

## 45 seconds is the ceiling, so long operations return domain status

Every MCP host bounds a tool call and the strictest default in the field is sixty seconds (Codex).
`TOOL_DEADLINE_MS` leaves room for the round trip and keeps the connector inside every host's
ceiling without configuration. A tool that outlives its host's ceiling is reported to the user as a
**broken server**, and the true answer — the platform was slow — never reaches them.

Anything that takes minutes returns the owning domain's status and continues server-side.
`project_status`, `story_status`, `conversion_status` and `pipeline_status` compose the durable
records and run state a parent needs; a cloud file write or delete is started and followed for at most
`FILE_OPERATION_ANSWER_MS`, then answered with its operation, which `file_operation_status` reads. `registerCatalogue` enforces the deadline per call (the
delegated mode's handover answers within `HANDOVER_WAIT_MS` instead) and
converts a throw into an `isError` result the model can read and act on, because an exception
crossing the transport tells it only that something went wrong somewhere. Each status renderer
ends with a single `next:` line so the parent follows the domain workflow and does not invent a
polling strategy or treat a parked run as failed. What HAPPENED along the way is read from the cursor feeds
(`project_activity`, below) — a feed is never the answer to where a run stands.

## The story tools speak planning

A user story is a planning CARD of `VIABLE_USER_STORY_TYPE` under its project card, and every change to one
is a transition executed through `ConnectorApi.planning` — a `PlanningFacade`: the client facade
`appendPlanningClient` registers over HTTP, and `ensurePlanningService(ctx).for(scope)` in the
platform's in-process host. The scope a call answers for is the CREDENTIAL's; a tool sends none.

| Tool | Facade call |
|---|---|
| `list_stories` | `cards.list({ ...storyHelper.storyQuery(project, { status, area }), page, size, sort: STORY_ORDER })` → `storyHelper.renderStories` |
| `search_stories` | the same with `{ q }` |
| `create_story` | `execute({ action: create, card: { kind: card, type: VIABLE_USER_STORY_TYPE, parent, title, fields: { primary: false, area? } } }, { wait: true, timeout: COMMIT_WAIT_MS })` — `area` only when the person named one, by KEY (`AREA_KEY_PATTERN`, ≤ `AREA_KEY_MAX`; a custom area's slug from `project_apps` included); the platform checks it against the project's map and keeps it over the formatted area |
| `update_story` | `storyHelper.resolveStory` → `execute({ card, action: update, changes: { title }, expectSeq: head ?? seq }, { wait: true, … })` |
| `delete_story` | `storyHelper.resolveStory` → `execute({ card, action: delete }, { wait: true, … })` → the project-lock poll |
| `develop_story` | `storyHelper.transit(deps, project, storyId, start, 'connector:develop-story')` — a planned story lands `in-design` (designed, then developed in the same go), a designed one `in-progress` |
| `reset_story` | `storyHelper.transit(…, reset, 'connector:reset-story')` — failed, design-failed or completed back to planned; in progress back to designed (its design kept); a designed story and one in design are refused |
| `complete_story` | `storyHelper.transit(…, complete, 'connector:complete-story')` — in progress only |
| `story_status` | `storyHelper.resolveStory` → the card, its run (the design row `card-design:<id>` while it is in design, else its development), pending inquiry, warning and landing mark |
| `start_story_batch` | `ensureSession` → each `storyIds` ref `storyHelper.resolveStory`d to its card id (deduplicated; none = `{}`, every planned or designed story) → `api.project.batch.start` → `statusTextHelper.renderBatchStatus` |
| `story_batch_status` | `api.project.batch.get` → the batch in implementation order (code, state, ordering reason), progress, halt reason phrased, `next:`; `null` → "No story batch has run" |
| `cancel_story_batch` | `confirm: true` → `api.project.batch.cancel` FIRST, then — when `current` has no outcome — `api.project.stop({ scope: story, storyId: current, confirm: true })`; `AgentNotRunning` there means the batch was between stories |

Rules the table rests on:

- **A tool NAME is a parent agent's vocabulary and is never renamed**, and neither is an argument:
  `storyId` stays `storyId` although the platform keys on card ids. New facts are added (`designSystem`
  on `confirm_project`, the project status line and the design-system section of `project_status`),
  never substituted.
- **`storyId` accepts a code or an id**, because `list_stories` prints the CODE — the handle every
  generated file names a story by. `storyHelper.resolveStory` asks for both at once, the id wins, a code is also
  tried uppercased, and neither answers for a story of another project (`ProjectWorkcardNotFound`).
- **A story moves through its flow by ONE helper.** `storyHelper.transit(deps, projectId, ref,
  transition, cause)` resolves the story, executes the transition awaited to its commit and answers
  `{ card, status }` from `story.status`. Development is the story's `start`, not a call of its own:
  the platform begins the run once that move COMMITS — the design run for a planned story, which goes on
  into development by itself; the development for a designed one — and refuses it there too (the flow,
  one run per project, the balance). `reset_story` (the manual recovery: `failed`, `design-failed` and
  `completed` → `planned`, `in-progress` → `designed`; never from `designed` or `in-design`; the code
  generated for it stays) and `complete_story` (`in-progress → completed`, nothing generated or stopped)
  are the browser's two manual moves. The wait is `COMMIT_WAIT_MS`, well inside the tool deadline; a late
  commit is not a failure — the transition is durable — so the tool answers from `story_status`
  rather than outliving the host's ceiling. A refusal is thrown, and no status is read to hide it.
- **A story a person writes goes as written, with no area.** Re-formatting the narrative and deciding
  the area are the platform's, done in its planning middleware for the `connect` channel; a connector
  that guessed an area would be a second answer. `update_story` carries only `title` and the head it
  read, so a change made in between is refused (`WorkcardConflict`) rather than overwritten.
- **The delete commit is no proof the slot is done.** It says the card is gone and nothing about the
  placeholder screens still being retired under the project lock, so `delete_story` keeps its two
  unlocked observations.
- **Stories are read in `order`, then `createdAt`**: `order` is the analysis's flow ordinal (a
  connective story sits at a fraction between two steps). `storyHelper.renderStories` keeps the line shape a parent
  already reads — `code · status[ · primary][ · landing gate][ · area]` over the narrative — under a
  header counting the page by intrinsic state. A new fact is a new FLAG beside `primary`; the area
  stays last.
- **The landing gate story is read off the card the tool already holds** (`fields.landing`, at most
  one per project, decided by the platform at initialization — a connector never sets it). The list
  flags it; `story_status` and `develop_story` pass the resolved card to `statusTextHelper.renderStoryStatus`, which
  adds `LANDING_NOTE` under the status line, and their structured result gains `landing: true`. No
  second call and no change to `connect.story.status`: that route carries the run, not the card's
  fields. It is said because developing that story also replaces the guest-home sketch with the real
  component, which the narrative alone never tells a parent.
- **A planning refusal is phrased like any other**: `planning:illegal-transition:`,
  `workcard-conflict:`, `workcard-not-found:`, `fields-invalid:`, `commit-timeout:`, `commit-failed:`
  and the story markers (`viable-project:story:not-found:` / `:missconfigured:`) each have a sentence in
  `REFUSALS`.

- **A sign-in refusal is phrased**: `oauth:sign-in-required:` (detail `<url> <code>`, the code absent
  while no device sign-in is pending), `oauth:token-rejected:` (an environment token that was refused
  is never replaced) and `api:auth:guard:auth-token` (a file token the platform refused — forgotten,
  the next call signs in). Each ends with "call this tool again".

- **Run all, Stop and Steer are the browser's own controls.** `start_story_batch`'s batch is the
  PROJECT's (no story route), started over planned and designed user stories only, ordered by the platform before
  its first story, and each of its stories runs exactly as `develop_story`'s would (`run_all_cards` is
  the cards group's Run all over every type); `start_story_batch` is never a near-twin
  of `develop_story` in its description. `stop_agent { scope?: run | story | batch, storyId?, confirm? }`
  sends only what it was given (a `storyId` resolved to its card): a `story` stop rolls the running card
  (any work type) back to where that run started — a design run leaves it `design-failed`, a development
  returns it to `designed` —, `batch` also cancels the batch, `run` (an open-ended
  change) stops once the model's current answer arrives and keeps its edits — so every scope but `run`
  (an omitted scope included) needs `confirm: true`. A stop opens no session; `steer_agent { prompt }`
  does (`ensureSession`: its content check is a model call) and answers the queued message id.
  `AgentNotRunning`, `WorkcardBatchActive` and `WorkcardBatchEmpty` are phrased in `REFUSALS` by their
  `viable-common` markers ("Nothing is running on this project right now …"). `project_status` says
  `agent: stopping (…)` while `agent.stopping`, and names `steer_agent` / `stop_agent` while
  `agent.steerable`.

## Work cards: the `cards` tool group, and `modify_project` triaged

Every work type is a planning card too, so the `cards` group works through `ConnectorApi.planning` like the
story tools, plus `ConnectorApi.cards` for what planning cannot answer alone (`connect.cards.*`). It is ONE
capability group (`PLATFORM_CATALOGUE.capabilities` `cards`), offered on every host and target; helpers
`cardsToolHelper` (`tools/cards.ts`: type words, the query, `resolveCard` by code or id of ANY work type,
the renderers, `routeMissing`, `currentDocument` / `designOf` / `renderDesign`) and `cardsPlanMemoOf(api)`.

| Tool | What it does | Annotation |
|---|---|---|
| `list_cards { projectId?, type?, status?, container?, page? }` | every work type (`container` → `within`), `status` one of the work flow's seven (`planned`, `in-design`, `design-failed`, `designed`, `in-progress`, `completed`, `failed`), each line `code · type · status[ · in <container code>]` | read-only |
| `create_card { projectId?, type: auto\|user-story\|spec\|feature\|improvement\|task, title, description?, cards?, inputs? }` | a named type is filed `typeBy: person`; `auto` files a user story with the marker `typeBy: auto` (`ViableTypeBy.Auto`), which asks the platform's type check on `connect`; `cards` (spec/feature only) moves existing cards in on the person's scope; `inputs [{ name, secret, note? }]` (a task only — with `auto` they make it a task) are written into the description under `CARD_INPUTS_HEADING`, NEVER a value | write |
| `update_card { projectId?, cardId, title?, description?, proposals? }` | title/description with `expectSeq`; `proposals [{ id, decision: accept\|dismiss }]` rewrite only those items' `status` on the `proposals` document | idempotent write |
| `retype_card { projectId?, cardId, type }` | `TransitionAction.Retype` with the fields fitted (`viableWorkHelper.fieldsFor` / `unsetFor`) and `typeBy: person`; a cards client only (`retype:client` otherwise) | idempotent write |
| `run_card { projectId?, cardId, develop_only? }` | the person's `transit start` (cause `connector:run-card`; late commit → answered from status), then `card_status` — Start = design, then develop: a planned card is designed and developed in the same go, a designed one developed from its design as it stands (stale text is built as is, with a warning). `develop_only: true` is the web's Develop only — the same Start without browser tests (`fields.e2e: false`) through its OWN route, `cards.developOnly { card }` (never a planning execute: no field travels on the old payload), from planned, design-failed, designed or failed; an absent member or a 404 → `DEVELOP_ONLY_UNSUPPORTED`, nothing started; without the argument the call is byte for byte the old one | write |
| `design_card { projectId?, cardId }` | `ensureSession`, then the person's `transit design` (cause `connector:design-card`, `COMMIT_WAIT_MS`; late commit → answered from status), then `card_status` — designs only and stops at `designed`; on a card holding a design it realigns that design; spends like `run_card` (Design then Start count as one run) | write |
| `run_cards_together { projectId?, cards[], title? }` | `cards.together { cards: ids, start: true }` over cards that are not running (planned, design-failed, designed or failed, in no spec), then the spec's status | write |
| `run_all_cards { projectId?, confirm? }` | without `confirm`: `cards.plan` rendered, remembered for 30 min, nothing run; with `confirm: true`: the remembered proposal (else a fresh one) → `cards.runAll` | write |
| `rerun_card { projectId?, cardId, scope: failed\|unfinished }` | `cards.rerun { card, scope }` (`CARD_RERUN_SCOPES` = the wire values of `WorkRerunScope`): a spec or a feature started as the person's Start for exactly its failed cards (their design or their development — `failed`, `design-failed`) or its unfinished ones (planned, designed, design-failed, failed; a feature: its user stories) — spends credits like `run_card` for a spec or a feature, no `confirm` (as `run_card`); answered `renderRerun` + the card's status | write |
| `repair_card { projectId?, cardId }` | `cards.repair { card }` (an absent member → `CARDS_UNSUPPORTED`): a failed card the project itself holds up, told by a lead in its warning (`REPAIR_LEADS`: `project-repair:broken`, and the `design-repair:` leads stored cards still carry) — the platform mends the project, then starts the card's last assignment (Design or Start) again; spends credits (the free-flight floor, then the card's own gate), no `confirm`; answered `renderRepair` (accepted: followed through `project_activity`, never repeated — `CARD_REPAIR_FOLLOW`) + the card's status | write |
| `card_status { projectId?, cardId }` | `cards.status`: members, plan, open proposals, a task's inputs `set`/`missing` with `inputsUrl` (where the USER types a secret), run, question, `next:` | read-only |
| `card_design { projectId?, cardId }` | `cardsToolHelper.designOf` → `renderDesign`: the card's current design digested, what its development learned, a container's overview, `next:` | read-only |
| `card_flow { projectId?, cardId }` | `cards.flow` (an optional member; absent or 404 → `CARD_FLOW_UNSUPPORTED`): the card's runs, oldest first, each with the steps done, the one it is at or failed at, those ahead | read-only |
| `delete_card { projectId?, cardId }` | the delete, then the two unlocked observations `delete_story` waits for | destructive |

**The `records` group** (`tools/records.ts`, `recordsToolHelper`) is what the project knows about itself — entities with attributes,
screens, layouts, tests (`viable-common` § records):

| Tool | What it does | Annotation |
|---|---|---|
| `list_records { projectId?, kind? }` | `records.list`: a line per record — key, title, state, hint | read-only |
| `get_record { projectId?, kind, key }` | `records.get`: the record whole, the open cards that use it, its `seq` | read-only |
| `save_record { projectId?, kind, key?, record, seq? }` | `records.save { record, expect: seq ?? null }`: the WHOLE record; no `seq` → a new one, its key spelled from its name (`RECORD_UNNAMED` when none can be); the lists its kind always holds are filled in (`RECORD_LISTS`). `saved: false` (another `seq`) → an error answer with the record as it stands | write |
| `delete_record { projectId?, kind, key }` | `records.remove`; an open card's record is refused (`record-in-use`) | destructive |

- `ConnectorApi.records` and `cards.flow` are optional members: a connector or a platform older than them answers
  `RECORDS_UNSUPPORTED` / `CARD_FLOW_UNSUPPORTED`, never an error.
- `version`, `key`, `origin`, `state` and a test's last run are the platform's: what a caller sends for them is ignored.
- A body its kind does not have arrives as `planning:fields-invalid:body:…`; that marker, `record-in-use` and `record-key` stand
  before the generic story refusals in `tools/refusal.ts`, so nobody is told about a story.
- Spec: `tests/records-tools.spec.ts`.

- **Story tools are untouched**: their names, inputs, bodies and answers stay as they were; `create_story`
  never sends the marker, so a story stays a story.
- **`next:` follows intrinsic state** (`nextOf`, `renderStatus`): a question, a waiting run or missing task
  inputs first; then intrinsic planned → `run_card` — a `designed` card (intrinsically planned on purpose)
  `run_card` develops its design or `design_card` realigns it first, a failed one (`viableWorkHelper.isFailed`:
  `failed`, `design-failed`) `run_card` runs it again (only the members still open) — unless its warning carries a
  design-repair lead (`DESIGN_REPAIR_LEADS`, `tools/consts.local.ts`, matched anywhere in the wrapped warning): then
  `repair_card` (`CARD_REPAIR_NEXT`; `card_design`'s `designNextOf` says the same); intrinsic in progress
  (`in-design`, `in-progress`) → `card_status` or `project_activity`; closed → settled.
- **`card_design` reads documents, never a route of its own.** `cardsToolHelper.currentDocument` lists the
  card's specifications of one category over the planning card list (`kind: specification`, `parent`,
  `category`, `CARD_DOCUMENT_PAGE` = 16) and takes `specificationHelper.currentSpecification`; `designOf`
  reads `design` (and a container's `summary`): a design at `WORKCARD_DESIGN_VERSION` becomes the digest
  (`CardDesignDigest`: revision, screen / component / entity names, endpoint aliases, a container run
  design's `units`, `learned` facts), another shape version only `outdated`, a summary at
  `CONTAINER_SUMMARY_VERSION` the overview (children, integration requirements met / unmet / not checked);
  a body that does not parse reads as absent. `renderDesign` caps each name list at `CARD_DESIGN_NAMES_MAX`
  (12, then `+n more`) and ends with its own `next:` by status (`designNextOf`: in design → wait,
  designed → `run_card` or `design_card`, planned → `design_card` or `run_card`, developed → `run_card`
  continues it with its tests, in testing → `card_status` while the test run works, gaps → `run_card`
  fixes the open gaps and tests again).
- **`create_card` and `update_card` mark the card's references** (`cardsToolHelper.markReferences`): when
  `referenceScanHelper.scan(title + description)` finds a link or a research cue, `cards.references { readReferences:
  true }` after the write, so the platform reads them at the card's Start (`CARD_REFERENCES_READ` in the
  descriptions); never switched off; a bare 404 is ignored (the card is written all the same), another refusal
  is one appended line. A card no switch was set for is never read.
- **A card's files** (`attach_card_files`, `card_materials`, `remove_card_file`) and a request's or a steering
  message's (`modify_project_with_files`, `steer_agent_with_files`): part [materials](parts/materials.md).
- **A platform older than the cards routes** answers a bare 404: `card_status`, `run_cards_together`,
  `run_all_cards`, `rerun_card` and `repair_card` answer `CARDS_UNSUPPORTED`; `run_card` keeps its lead line.
- **`modify_project` asks `connect.project.requestWithMaterials` (no batch) first** (`requestToolOf(api)`,
  `tools/request.ts`) — the platform then also reads the request's links, "search online" requests and npm
  packages when its run starts (`REQUEST_REFERENCES_READ` in the descriptions) —, then `connect.project.request`,
  then the released `project.modify`: each bare 404 moves to the next route with the same prompt, remembered per
  API (`withMaterials()`, `supported()`), the last answering exactly the released `{ project }`. Its answer is `renderRequest(view)` (question / fix / the cards filed and the
  start — a refused start's `refusal` is the marshalled error, rebuilt with `ResilientError.ensure` and
  phrased like a thrown one) over the project status, structured `{ project, request }`. The request is an
  ATTENDED call (`attendedCallHelper`, `tools/attended.ts`): joined in `deps.inflight` by tool + arguments
  and raced against `REQUEST_ANSWER_MS` (38 s); still being read — the project status, `project_activity`
  named, and on a stdio host the hint that calling modify_project again with the same prompt waits on this
  request; an identical repeat joins the running request, or collects the settled one nobody was told
  (once, within `ATTEND_REJOIN_MS`, 15 min — later the same words are a new request). In the delegated
  mode the handover attends it instead. `renderRequest` reads `apps` (the platform answers a change of the
  app structure as `fix` on this wire) and any unknown kind as the fix line. The description carries the
  triage sentence and `PROPOSALS_BESIDE_RUN` (a request beside a running card run is read-only: answered,
  its work PROPOSED, never filed). After a `question` answer — what such a request answers — it (and
  `modify_project_with_files`) reads the open proposals (`proposalsToolHelper.open`) and, when there are
  some, appends `renderOpen` and adds structured `proposals`; any other kind, none open, no member or a bare
  404 ⇒ the answer byte for byte as without them (`openAfter`, `catalogue.ts`).
- **Card proposals — what a request beside a running card run proposed** (`tools/proposals.ts`,
  `proposalsToolHelper`; `ConnectorApi.project.proposals?` = `connect.project.proposals.{list,accept,dismiss}`,
  OPTIONAL — a host's own API without it and a bare 404 (`cardsToolHelper.routeMissing`) both answer
  `PROPOSALS_UNSUPPORTED`). Three tools in the `free-flight` group, offered on every host; the person decides,
  never the model — every text says SHOW the proposal and file only what the user confirmed:

  | Tool | What it does | Annotation |
  |---|---|---|
  | `card_proposals { projectId? }` | `proposals.list` → each proposal `Proposal <messageId> · <date time> UTC · n card(s)`, each card `index · type word — title` (no type: `type decided when created`) and its gist (`PROPOSAL_GIST_MAX` 240), then `PROPOSALS_DECIDE`; structured = the view | read-only |
  | `accept_card_proposals { projectId?, messageId, items?: int[0..7] (1..8), confirm: boolean }` | without `confirm: true` ⇒ `ACCEPT_UNCONFIRMED`, no call and no session; else `ensureSession` (the format calls may be the delegating parent's), `proposals.accept` with `items` only when given (none = every card) → `Created n card(s) as the user's own — none started` + `next: card_status … run_card … once the user agrees`; a dismissed one ⇒ nothing created; still `open` without cards ⇒ another accept is filing it; structured `{ projectId, messageId, state, cards }` | idempotent write (accepting again answers the same cards) |
  | `dismiss_card_proposals { projectId?, messageId, confirm: boolean }` | without `confirm: true` ⇒ `DISMISS_UNCONFIRMED`; else `proposals.dismiss`; an accepted proposal stays accepted (its cards listed) | destructive, idempotent |

  The remote member sends only `items` (a closed body); the accept is always collected. `STATUS_TOOL_OF`
  maps `accept_card_proposals` → `list_cards`. Listings: `card_proposals` READ, `accept_card_proposals`
  ENSURES (in the credit set: each card is a format call), `dismiss_card_proposals` REPLACES (destructive
  set); presented as `ProposalsOutput` / `ProposalResultOutput` (`at` never crosses), and
  `RequestStatusOutput` carries an optional `proposals`. `instructionsHelper.compose` adds one sentence to
  the work-cards paragraph when `card_proposals` is offered. Spec: `tests/proposals-tools.spec.ts`.
- **Gate refusals are phrased per gate** (`refusalHelper.personRefusalPhrase` over `ConnectOutOfCredits`):
  balance below zero → the organization is in debt, nothing new starts until a top-up settles it; gate
  `spec` → the 100,000-credit floor (`SPEC_FLOOR_CREDITS`) or the Pro plan's free spec of the month; gate
  `change` → a positive balance; any other gate reads as before. Retype refusals (`retype:<why>`,
  `RETYPE_REFUSALS`), `artifact-locked:` and `card-type-not-allowed:` have their own sentences, and so do a
  re-run's (listed BEFORE the generic occupied and batch-empty entries, first match wins):
  `occupied:rerun:running` / `occupied:rerun:member` (the card or one of its cards runs) and
  `story-batch-empty:rerun:failed` / `:unfinished` (nothing to build), and a repair's
  `story-batch-empty:repair:not-blocked` (no design-repair lead: `run_card`, the web's Retry). A card's
  `design-repair:blocked:` / `design-repair:unresolved:` warning (or run error) reads as the block with its
  reasons and names `repair_card`. The repair's other refusals are its siblings' (`locked:`, `occupied:`,
  `story-batch-active:`, the balance).
- **Feeds**: `FEED_TOAST_WORDS` phrases `credits-finishing` (the run finishes, settled from the next
  top-up) and `credits-stopping` (the step finishes, then the run stops).
- **Listings** name every card tool in `LISTING_TOOLS` (credits, repeats; `rerun_card`, `repair_card` and `design_card`
  REWRITES, in the destructive, credit and repeating sets; `card_design` READ) and present them
  (`rerun_card`, `repair_card` and `design_card` as `CardStatusOutput`, `card_design` as `CardDesignOutput` through
  `cardDesign`) (`CardPageOutput`, `CardOutput`, `CardStatusOutput`, `CardsRunAllOutput`, `CardDeletedOutput`;
  `modify_project` → `RequestStatusOutput` = the project status + an optional `request`).
- **The words carry the two stages.** `run_card` / `develop_story` say a planned card is designed, then
  developed, a designed one developed as it stands; `design_card` says it stops at designed and realigns an
  existing design; `run_cards_together` and `rerun_card` name the statuses they take; the server
  instructions (`instructionsHelper.compose`) give the story flow (planned → in-design → designed →
  in-progress → completed | failed, design-failed) and `run_card` / `design_card` / `card_design`, and
  `PLATFORM_CATALOGUE.capabilities` `stories` and `cards` say the same.
- Spec: `tests/cards-tools.spec.ts` (the group whole, the marker, inputs without values, members, the start and
  its status, `design_card`'s move and its refusals, a designed card's next action, `card_design`'s digest,
  overview, absent and outdated design, the per-gate phrases, Run together, Run all's proposal and its
  confirm, a container's re-run and its refusals, a blocked card's repair (its route, the member-less connector, its
  refusals, the warning and `next:` of a blocked card), the status rendering,
  proposals, the older platform, the triaged `modify_project` and its fallback, the routes over HTTP).

## An irreversible tool asks for `confirm: true`, and every tool declares its annotations

`delete_project`, `delete_file`, `purge_origin`, `git_discard`, `git_revert`,
`disconnect_github`, `revoke_access_token`, `publish_production`, `cancel_story_batch`, `accept_card_proposals` and
`dismiss_card_proposals` take `confirm` (`z.boolean()`,
described, NO default), and `manage_app_user`'s `remove`, `manage_app_group`'s `delete` and every
`stop_agent` scope but `run` take it as an optional field the action requires; each answers "Not done … ask the user" without a single platform
call unless it is `true` — the confirmation is the TOOL's, a person agreed before the route is reached.
`serverInstructions` names the same set in one sentence. `delete_project` also
REQUIRES `projectId` (`z.string().min(1)`, never the attached project by default) and, on a
session-capable host attached to that project, closes the session first (`deps.release`, else
`currentSession()?.close()`) and `deps.detach()`es, then `api.project.destroy` → `{ id, name, alias }`;
on a local target it says the files and `.viable/` stay. There is no tool and no `api.project` member
that force-releases a project's lock: the connector never had a safe use for it (a run still working
is not stopped), and a platform keeps the old route only to answer that it is no longer supported.

`ToolDefinition.annotations` is REQUIRED — the MCP tool annotations a host shows the person approving
a call — and `registerCatalogue` passes it through beside the title, description and input schema.
The shapes are public presets (`tools/consts.ts`, exported from the root and `./tools`, so a profile
or a host builds on the same four): `READ_ONLY` (reads, statuses, descriptions), `WRITE`
(additive changes, the task and question loop), `IDEMPOTENT_WRITE` (setting a value: settings,
`update_story`, `reset_story`, `attach_project`, `stop_local`, `set_local_service`) and
`DESTRUCTIVE` (`delete_project`, `delete_story`, `purge_origin`, `reinitialize_project`, `git_revert`,
`cancel_story_batch` and `stop_agent` (both idempotent — a story stop rolls code back),
`publish_production` (it replaces the live site), and — also idempotent —
`write_file` (it replaces a file whole), `delete_file`, `git_discard`, `disconnect_github`,
`revoke_access_token`, `dismiss_card_proposals` and `production_control` (it takes the live site down or restarts it);
`accept_card_proposals` (it only adds cards, and answers the same ones again), `preview_control` and
`link_github_origin` are `IDEMPOTENT_WRITE`); `openWorldHint` is `false` everywhere except
`convert_project`, which may clone a repository from the internet. A new tool picks one; a read is
never destructive (`catalogue.spec.ts` pins the destructive set).

## References: the platform reads the prompt's links, research requests and packages

`create_project` and `confirm_project` go through `referencesToolOf(deps.api)` (`tools/references.ts`,
one `ReferencesTool` per `ConnectorApi`, `memoHelper.oncePer`): `create` asks
`project.createWithReferences` (`connect.project.createWithReferences`, the platform scans the prompt —
pages, public S3 objects, public Google Drive folders, "search online" requests, npm packages — and reads
them before the drafting), `confirm` asks `project.confirmWithReferences` (the init refreshes the
references the confirmed specification adds). The arguments are the released members' — a delegated
create still names its unattached `sessionId`, and target `local` + llm `local` still sends the prompt
(the platform fetches the links with no model; research records a gap).

- **A newer SDK against an older platform keeps working.** A bare `ApiStatusError` 404 with NO incident id
  (Fastify's own answer for a route it does not have) makes the member ask the released route with the
  same arguments and remember it for that API (`supported()` → `false`): the 404 is paid once. A refusal
  the platform DECIDED is thrown as it came — its own class in development, an incident-id 404 in
  production — never retried on the released route. An implementation of the interface without the two
  members (written before them) is answered by the released routes from the start.
- **The descriptions say it** (`REFERENCES_READ`, `REFERENCES_CONFIRMED` in `tools/consts.local.ts`, used
  by the catalogue AND the listings' own descriptions): links fetched and read, a "search online" request
  researched, named npm packages checked and a suspicious or look-alike one refused, `list_materials`
  showing what was fetched, researched and generated. `create_project_with_files` reads them too.
- **What came of them** is `list_materials`' and `read_material`'s ([materials](parts/materials.md)): the
  ledger and the generated documents after the files, a generated document read by its path.
- Spec: `tests/references-tools.spec.ts` (routes and bodies, the tools on a platform with the routes, the
  404 fallback asked once, a decided refusal not retried, an implementation without the members, the
  delegated local create, the descriptions, the catalogue rendering, the generated read).

### `confirm_project`'s `implement` choice

`confirm_project { implement?: 'preview' | 'spec' }` (`ViableImplementChoice`, described by `IMPLEMENT_INPUT`;
the description and the listings' say it through `IMPLEMENT_CONFIRMED`, `tools/consts.local.ts`): `preview`
draws the application only, `spec` also implements the specification right away and costs a spec — the Pro
plan's free spec of the month, otherwise 100,000 credits; the Free plan needs topped-up credits. With
`implement` the tool calls `project.confirmImplementation` (never `referencesToolOf`: that route refreshes
the references itself); without it the tool is exactly the references confirm above.

- **The choice is never downgraded.** A bare 404 with no incident id, or a `ConnectorApi` without the member,
  answers `IMPLEMENT_UNSUPPORTED` (`isError`: not offered yet, nothing confirmed, call again without
  `implement`) — never a fallback to a preview. A decided refusal (`ConnectOutOfCredits` from the spec gate)
  is thrown as it came.
- Spec: `tests/confirm-implementation.spec.ts` (the member's route and body, the new route with the choice
  and the released one without it, the 404 and the member-less host, the decided refusal, the descriptions).

## Files: sent from this machine, read on every host

`create_project_with_files`, `attach_card_files`, `modify_project_with_files` and `steer_agent_with_files`
(only where `toolHostHelper.uploadsMaterials`: a stdio host, never target `local` AND llm `local`);
`list_materials`, `read_material`, `card_materials` and `remove_card_file` (every host) — the precheck, the
send and seal, the 45-second answer and the words: part [materials](parts/materials.md).

## A cloud target's files and preview are the web editor's and sandbox card's own calls

All cloud-target only (`toolHostHelper.cloudTarget`), on both hosts; a local project's tree and
process are on the user's machine, read and run directly.

- **`list_files { kind?, category? }`** — no kind (or `sources`): `files.list`, the generated
  sources; `stories` / `meta` / `all`: `files.meta` (the story documents, the specifications beside
  the sources narrowed by `category` — sent with `meta` only — or every metadata document).
- **`read_file { path }`** answers the content as the text, cut at `FILE_READ_CAP` (100 000
  characters) with a note naming the full length; `structured` carries `path`, `length`, never the
  content twice.
- **`write_file { path, content }`** replaces the whole file; **`delete_file { path, confirm }`**
  refuses without `confirm: true` and makes no call. Both go through `fileOperationsToolOf(api)`
  (`tools/file-operations.ts`, one per `ConnectorApi`): the change is STARTED (`files.write` /
  `files.removal`, answered `queued` at once) and followed by held reads of `files.operation`
  (`wait` ≤ `CONNECT_FILE_OPERATION_WAIT_SEC`) until a verdict or `FILE_OPERATION_ANSWER_MS` (35 s from
  the call, under `HANDOVER_WAIT_MS` and `TOOL_DEADLINE_MS`). Every read is planned to END inside that
  bound — its hold plus the hop margin —, an unheld or failed read rests `FILE_OPERATION_PAUSE_MS`
  first, and a failed read keeps the last state known. What each outcome answers:
  - `saved` — exactly the released answer, text and structure (`{ projectId, path, buildWarning? }`):
    "the preview was rebuilt" or, when the rebuild failed, that it FAILED and the last good build still
    serves (`build: failed` with no warning carries `FILE_BUILD_FAILED_UNSAID`) — the change stands.
  - `failed` — the marshalled refusal is `ResilientError.ensure`d back into its class and THROWN, so
    the tool boundary phrases it exactly as the released save's refusal (person refusals included);
    an empty `error` is `isError` "Not written … gave no reason — the file is unchanged".
  - still running at the bound — NOT an error: `written: true` "Wrote/Deleted X. The preview is still
    rebuilding", otherwise "accepted but not written/done yet. Do not write/delete it again", each with
    the exact `file_operation_status {"projectId",…,"operation",…,"wait":20}` call;
    structured `{ projectId, path, operation, state, written? }`.
  - `lost` (and `expired`, which a start cannot normally meet) — not an error: written → the rebuild's
    outcome unknown; otherwise whether the file changed is unknown, `read_file` / `list_files` tell,
    write or delete again only if needed.
  - **An older platform keeps working**: a bare 404 with no incident id on the START (or an API without
    the three members) → the released `files.save` / `files.remove` with the same arguments, remembered
    per API (`supported()` → `false`). A start that answered is never repeated on the released route; a
    decided refusal is thrown as it came.
  A protected file (manifests, build configuration) is refused by the platform as
  `target-integrity:<path> … cannot be edited`, phrased as that one file (`PROTECTED_FILE_DETAIL`),
  never as the tree failing its shape check.
- **`file_operation_status { operation, wait? }`** (read-only, cloud target) — one read of
  `files.operation`, held up to `wait` seconds (0–20): the operation as structured output
  (`{ projectId, ...ConnectFileOperation }`) and one sentence per state — queued, writing, building
  (read again, the call printed), saved (+ the rebuild note), failed (the phrased refusal, or "gave no
  reason"), lost, expired ("no record of this operation is kept — read the file"). A settled state is
  never `isError`; a platform without the route (or an API without the member) answers
  `FILE_OPERATIONS_UNSUPPORTED`.
- **`preview_control { action: start | restart | stop | rebuild }`** → `sandbox.run` / `restart` /
  `stop` / `rebuild`, answered with the workload line (`statusTextHelper.renderSlot`); a rebuild
  goes on after the answer under the project lock. Never the production site.
- **`list_slots`** (any host, any target) — every workload of the organization, one line each plus
  its warnings. `viable-slot:not-found:` is phrased as a project with no workload yet.

## The person's choice and the structure step: `project_structure`, `update_project_structure` and `accept_project_structure`

- **The person's vocabulary is the wire's.** A tool's **`blueprint`** is the kind of product (web, scalable,
  ai-pipeline, ai-agent, game, work-management, work-management-tenanted, bot, ai-bot) — `CatalogueChoice.blueprint`;
  its **`case`** is that blueprint's kind of work, game kind or bot kit — `CatalogueChoice.case`; the **stack**
  (`CatalogueChoice.stack`, `owlmeans-fullstack-ts`) is no argument and is never shown while the platform runs
  one. `structureToolHelper` (`choiceFrom` onto the wire, `choiceLine` and the presenter back) only moves the
  snake-case arguments onto the wire bodies (`ConnectCreateWithChoiceBody`, `ConnectStructureSubmitBody`,
  `CatalogueChoice`). Only `describe_blueprints`' released output keeps the registry's older names; its
  description (and the listing's) says the mapping (`BLUEPRINTS_MAPPING`, naming no tool — a listing names
  only what it offers): each entry is a stack, its `cases` are what a tool takes as `blueprint`, each
  case's `categories` what it takes as `case`.
- **The choice** (`tools/structure.ts` `structureToolHelper`, inputs `structure/consts.local.ts`):
  `create_project`, `create_project_with_files`, `convert_project` and `update_project_structure` take the
  optional `CHOICE_INPUT` (`blueprint`, `case`, `bot_platforms`, `tenancy { users, operators }` — every one
  absent = Auto; no `category`, no stack); the creates' `review_structure` (`REVIEW_INPUT`) is still accepted
  and always on — `false` changes nothing.
- **Every creation stops.** `create_project` and `create_project_with_files` ALWAYS create through the OPTIONAL
  `api.project.createWithChoice` (`connect.project.createWithChoice`) with `reviewStructure: true`, so every new
  project waits at its structure step for the person (the platform files `agreementRequired` for a client at or
  above its agreement floor). `choiceOf(args)` → `{ choice, review, asked }` decides only what happens without the
  route: the bridge's member absent, or a bare 404 (`routeMissing`), with a choice or an explicit review asked ⇒
  `CHOICE_UNSUPPORTED` (nothing is created, the choice is never dropped in silence); a bare prompt ⇒ the released
  create (`referencesToolOf(...).create`, `materials.create`). `convert_project` keeps the released convert when
  nothing is asked and `api.convert.createWithChoice` otherwise; naming a filed project with a choice refuses
  (its case was settled when it was filed).
- **The person decides** (`STRUCTURE_DECISION`, shared by the create tools' `CHOICE_SAID`, the accept tool, the
  awaiting `next:` and the instructions): show the platform's suggestion and `describe_blueprints`' options, ask the
  person to choose the blueprint and case and to agree to the structure — it cannot be changed later —, then
  `accept_project_structure` with their choice and `agreed: true`; never choose or agree on their behalf.
- **`project_structure { projectId? }`** (`projects` group, READ) → `api.project.structure` →
  `renderStructure(view)`: status · revision, the choice (`blueprint: <wire case|auto> · case: <wire category>`,
  the stack unsaid) and the classifier's `suggestion` in the same words, areas (an area the person kept out of
  organizations — `tenanted: false` — says `no organizations`), one line
  per part (kind, mount, areas, queues, depends on, purpose), issues, the latest advice with its changes,
  the ideas count with the latest one capped, the kinds this platform takes (or the read-only line of a
  repair), refusal / error, then — awaiting — the structure as JSON to edit (sent back as
  `accept_project_structure`'s structure; a conversion's as `update_project_structure`'s), and `next:` (`nextOf`:
  working → read again; awaiting → the person's decision through `accept_project_structure` with the revision —
  `"bot_platforms": …` named too whenever the choice or the suggestion records a bot's platforms —, or
  an advice round first (a conversion: `update_project_structure` keeps an edit, `proceed_conversion` analyze);
  specifying → `project_status` then `confirm_project`; failed → the web application or a new project). Member
  absent or `routeMissing` ⇒ `STRUCTURE_UNSUPPORTED`.
- **A printed structure round-trips.** Both tools that take a `structure` parse it through `STRUCTURE_INPUT`, whose
  `AREA_INPUT` names every area field the platform prints — `key`, `kind`, `segment`, `label`, `marker`, `tenanted` —
  because the MCP layer strips an unknown key and this SDK is at the agreement floor, where the platform restores no
  missing switch: a field absent here is a person's choice lost (an area kept out of organizations re-tenanted). The
  structured output's `STRUCTURE_AREA` and its presenter carry `tenanted` too (never `marker`: the platform derives it
  from the key); a new area field joins all three.
- **`update_project_structure { projectId?, revision, blueprint?…, structure?, advise?, ideas?, confirm? }`**
  (`projects` group, WRITE; listing `REWRITES`) → `api.project.submitStructure(id, submitOf(args))`: the
  choice arguments given replace the whole choice; `advise: true` or non-blank `ideas` is an ADVICE round
  (`isAdvice`) — billed as part of the initialization (the plan's project allowance first, then credits), so a
  `ConnectConfirmationRequired` (action `structure-advise`, `STRUCTURE_ADVICE_COST`) or a bare 428 answers
  the cost and the exact call to repeat with `confirm: true` (`confirmedCall`), pushed through `notify`.
  Without advice it takes only a CONVERSION's edited structure (kept for its analysis): on a creation (the record's
  origin read first through `api.project.structure`) it answers `ADVICE_ONLY` (isError) and sends nothing — a new
  project's structure is taken by `accept_project_structure` alone. An advice round's content check runs on the
  project's own session (`ensureSession`) in the delegated mode.
- **`accept_project_structure { projectId?, revision, blueprint, case, bot_platforms?, tenancy?, structure?, agreed }`**
  (`projects` group, WRITE, `IDEMPOTENT_WRITE`; listing `REPLACES`; inputs `ACCEPT_INPUT` — `blueprint` and `case`
  required, `case` null for a blueprint without cases, `agreed` only `z.literal(true)`) → `acceptOf(args)` →
  `ConnectStructureAcceptBody` → the OPTIONAL `api.project.acceptStructure` (`connect.project.structure.accept`).
  `agreed` not true or no blueprint ⇒ `AGREEMENT_MISSING`, nothing sent. The member absent or a bare 404 ⇒ the
  released `submitStructure(id, releasedOf(body))` without advice (the same decision on an older platform); neither
  member ⇒ `STRUCTURE_UNSUPPORTED`. Answer: "The person's decision is taken: the specification is written with this
  structure." + `renderStructure`. Delegated, the specification's model calls run on the project's session
  (`ensureSession`).
- **Status**: `statusTextHelper.atStructureStep(status)` — `waitingFor: person`, no pending inquiry, a
  `draft` project, no `waiting` run — makes `project_status` say "waiting for the person: the project
  structure" and name `project_structure` as `next:`; the released wire carries nothing else.
- **Refusals** (`refusal.ts`, the platform's `preliminary:*` markers): `agreement-required` (`StructureAgreementRequired`,
  said through `STRUCTURE_AGREEMENT_REQUIRED[decision|rounds]` — a decision is missing; the free advice rounds are
  used up — each followed by `STRUCTURE_DECISION`), `structure-invalid` (the issues),
  `case-choice` (the settle's issue codes, each said in the tool's words — `CHOICE_ISSUE_WORDS`:
  `stack-unknown` no such stack, `blueprint-unknown` no such blueprint, `case-unknown` no such case of it, …), `not-found` (no structure step: decided while drafting),
  `stale` (re-read, the new revision), `closed` (the step takes no change in its status), `unsupported`
  (`STRUCTURE_UNSUPPORTED_SUBMISSION`).
- **Instructions**: while `accept_project_structure` is listed the server instructions add the structure line:
  every new project stops at its structure step (`create_project` → `project_structure` →
  `accept_project_structure`), the person chooses and agrees, advice rounds through `update_project_structure`.
  Presenters `presentation/platform/structure.ts` (`STRUCTURE_OUTPUT`, all three tools: the choice and the
  suggestion as the wire's own `CatalogueChoice.blueprint` / `.case`, no stack — a listing profile's structured
  view is what a client reads first, so it must name the blueprint in force the person agrees to; each area with
  its `tenanted` switch). Specs:
  `tests/structure-tools.spec.ts`, `tests/profile-presentation-platform.spec.ts`; the closed stdio specs pin
  the input properties of the built editions.

## A project's applications: `project_apps`, `restart_project_app` and the app-change tools, on every host and target

A project is `main` at its address's root plus, when split, one app per group of areas under its own
mount (`/admin`, `/backoffice`, …) — each with its interface and server. All five tools are in the
`apps` capability group (`project_apps`, `restart_project_app`, `add_app`, `add_area`, `bind_area`),
`anyHost`, under every profile (listing annotations: `project_apps` READ, `restart_project_app`,
`add_app`, `add_area` ADDS — they repeat, an addition refused the second time; `bind_area` ENSURES — a
move of an area with nothing built is reversible and a repeat is refused; outputs `APPS_OUTPUT` and
`APPS_CHANGE_OUTPUT` = it + optional `summary`, `warnings`, `running`; presenters
`presentation/platform/apps.ts` `apps` / `change`).

- **`project_apps { projectId? }`** → `api.project.apps` → `appsToolHelper.renderApps` (`tools/apps.ts`):
  one line per app (`name · /mount · areas … · interface … · server …`, the capped cause beneath),
  then `Areas — a story's area is one of these keys:` and one line per area (`<key> (<kind>) · <app> ·
  <path> · segment … · <label> · only people granted <marker>`; the view's `areas`, the legacy view's
  four standard ones), the worker, and `next:` naming the failing app's restart. Its structured output
  (`APPS_OUTPUT`) carries `areas` too. A local project: the platform's map, and
  where each app answers in the local run (`localStatus().apps`).
- **The local executor runs every app-scoped shell command per app**, as the publisher does: `Build`,
  `ValidateBackend`, `ValidateWithRenderer` and `BootCheck` / `BootCheckStatus` take `args.app`.
  `createLocalShellHelper(...).bootCheck({ skipBuild?, wait?, app? })` boots that app's api package
  (`layout.apiPath(app)`) with its env (`targetEnv.backendEnv(app)`: the app map's port, base and mount,
  the boot-check port and schema over it) and polls its own health path (`appMapHelper.healthPath`);
  each app has its own job and verdict (`bootCheckStatus({ app })`, job key `<dir>#<app>`, main's
  `<dir>`), and the checks of one project share the boot-check port, so callers run them one after another. Absent or
  `main`: main's check, unchanged. Without a `DATABASE_URL` in the root `.env`, or with nothing listening
  where it points, the check starts nothing and answers `Boot check skipped: …` (phase `schema`): the engine reads
  that prefix (`START_SKIPPED`) as "not tried here", never as a fault of the code. Spec:
  `tests/executor-boot-apps.spec.ts` (fixture `tests/split-tree-fixture.ts`).
- **`restart_project_app { projectId?, app, web? }`** — cloud: `api.sandbox.restartApp` (`web: true` →
  `{ api: true, web: true }`, else `{}`); local: the run record must hold the app, then
  `makeRunStateHelper(dir).restartApi(app)` — the platform is never asked.
- **Refusals** (`REFUSALS`): `slot-app:unknown:` ("serves no application … project_apps lists"),
  `slot-app:restart-unsupported` / `slot-app:apps-unsupported` ("restart the whole preview with
  preview_control { action: restart }" — `restart_preview` under a listing). A bare 404 is told apart
  by `appsToolHelper.routeMissing`: no app marker AND `project.status` still answers ⇒ an older
  platform — "This platform reports one application (main)"; a restart then also reads
  `project.apps` (404 again ⇒ restart the whole preview; else "serves no application" + the list).
- **The app-change tools** (catalogue WRITE, never `confirm`; descriptions name the credits and
  project_apps) → the OPTIONAL `api.apps` (`ConnectorApi.apps.{add,addArea,bindArea}`; remote: only the
  named fields, `APPS_CHANGE_TIMEOUT_MS` 20 min, always collected; the in-process bridge is the
  platform's): `add_app { projectId?, name, mount?, areas?, newArea?: { key, kind, segment?, label?,
  restricted? } }` (at least one of `areas` / `newArea`, refused before the platform otherwise),
  `add_area { projectId?, key, kind, app?, segment?, label?, restricted? }`, `bind_area { projectId?,
  area, app }`. One behaviour, `appsChangeToolHelper.change` (`tools/apps-change.ts`): `api.apps` absent
  or `routeMissing` ⇒ `APPS_CHANGE_UNSUPPORTED` (names modify_project); else an attended call (as
  modify_project, `ATTEND_ANSWER_MS` 38 s): settled ⇒ `summary`, `Not everything went through: …`, then
  `renderApps(view)`, structured the `ConnectAppsChangeView`; still applying ⇒ "The platform is still
  <doing>: the project stays locked … project_apps … shows …" (+ "Calling <tool> again with the same
  arguments waits on the same change" on a stdio host only — a hosted host holds nothing between
  requests and is told to read project_apps / project_status), structured `{ running, projectId }`.
  The platform's `AppsChangeRefused` (`slot-app:change-refused:<sentence>`) is phrased as its sentence +
  "Nothing was changed — project_apps lists …". Spec: `tests/apps-change-tools.spec.ts`.
- **Stories**: `renderStories(items, page, total, apps?)` adds ` · app: <name>` (` · apps: a, b`)
  after the landing flag, the area still last, and `renderStoryStatus` an `app:` line — only for a
  card whose `fields.area` is a custom key or that names `fields.areas` (`appsToolHelper.workcardApps`
  reads the project card once, only then). Every other line, and `project_status` / `session_status`, stays byte-identical
  (`apps-tools.spec.ts`).

## A cloud target's git and its GitHub connection are the web Git dialog's own calls

All cloud-target only (`toolHostHelper.cloudTarget`), on both hosts — a local project's repository is
on the user's machine; group `git` in `PLATFORM_CATALOGUE.capabilities`; rendered by `gitToolHelper`
(`tools/git.ts`, words in `consts.local.ts`: `GITHUB_STATUS_WORDS`, `GIT_SYNC_WORDS`). Members
`ConnectorApi.git.{status,log,commit,discard,revert}` and `ConnectorApi.github.{authorize,publish,push,
pull,disconnect,repos,branches,link}` (`connect.git.*` / `connect.github.*`, the library's mirror types
`ConnectGit*` / `ConnectGithub*` — no `@owlmeans/git` dependency, statuses are strings).

- **`git_status`** (read-only): the connection line (login → repository · status words) and the
  tree — branch, head, ahead/behind, the first `GIT_FILES_SHOWN` changed paths. `git: null` reads as
  "the preview is not ready" with `preview_control { action: start }` as the cure — never as an error.
- **`git_history`** (read-only), **`git_commit { message }`** (`WRITE`, trimmed, ≤ 200),
  **`git_discard { confirm }`** and **`git_revert { hash, confirm }`** (`DESTRUCTIVE`; refused without
  `confirm: true` before any call; the hash is lower-cased and must match `^[0-9a-f]{7,40}$`; a revert
  is a NEW commit and its `dbWarning` is printed).
- **`connect_github`** answers the `authorizeUrl` the USER opens in the browser where they are signed
  in; GitHub returns to the OwlMeans web application, which completes it. No tool, route or member
  completes an authorization (`git-tools.spec.ts` pins it), and nothing ever carries the token.
- **`publish_to_github { repoName?, private? } | { owner, repo }`** (`WRITE`, in `answering`: the
  `conversion:publish-origin` refusal is the tool's own sentence); half an existing repository is
  refused locally. **`github_sync { direction: push | pull }`** answers a refused outcome
  (`conflict`, `rejected`, `no-remote`, `auth-failed`) as `isError` with the cure; a pull rebuilds.
- **`github_repositories { owner?, repo?, page?, search? }`** (read-only): repositories, or — with
  both `owner` and `repo` — that repository's branches; one of the two alone is refused locally.
  **`link_github_origin { owner, repo, branch? }`** (`IDEMPOTENT_WRITE`) records where an import comes
  FROM. **`disconnect_github { confirm }`** (`DESTRUCTIVE`, idempotent).
- The writes map to `git_status` for the handover's domain status (`STATUS_TOOL_OF`). The refusals
  `github:not-connected`, `github:not-published` and `oauth:invalid-or-expired-state` name
  `connect_github` / `publish_to_github`; `git-busy:` is the agent holding the project.
- Specs: `tests/git-tools.spec.ts`, `remote.spec.ts` (the thirteen routes and their closed bodies).

## A cloud target's production site is the web Publish dialog's own calls

All cloud-target only (`toolHostHelper.cloudTarget`), on both hosts — a local project is deployed from
its own machine; group `production` in `PLATFORM_CATALOGUE.capabilities`; rendered by
`productionToolHelper` (`tools/production.ts`, words in `consts.local.ts`: `PRODUCTION_STATUS_WORDS`,
`DOMAIN_STATUS_WORDS`, the actions `PRODUCTION_ACTIONS`, `DOMAIN_ACTIONS`). Members
`ConnectorApi.production.{status,publish,restart,stop,domain.{attach,verify,detach},auth,setRedirects}`
(`connect.production.*`). Never the preview — that is `preview_control`.

- **`production_status`** (read-only): never published, or the status words and — when live — the
  address (the custom domain once `linked`, else the generated host), the warnings, the domain line,
  and the next step.
- **`publish_production { confirm }`** (`DESTRUCTIVE`; refused without `confirm: true` before any
  call) — the publish starts and goes on after the answer; **`production_control { action: restart |
  stop }`** (`DESTRUCTIVE`, idempotent). Both in `answering`: the published-sites `limit-exhausted:`
  refusal (a stopped site's restart takes a unit too) is the tool's own sentence.
- **`custom_domain { action: attach | verify | detach, domain? }`** (`WRITE`, in `answering`): an attach
  needs `domain` (trimmed, lower-cased) and answers the two DNS records the USER creates
  (`CNAME <domain> → <cnameTarget>`, `CNAME <dcvName> → <dcvValue>`) with the provider's state of each,
  until the domain is `linked`; `null` from an attach is "publish first". `viable-domain:taken:` and
  `capability-required:feature:domain--custom` are phrased.
- **`production_auth`** (read-only) prints the issuer, the client id and the redirect addresses — the
  client secret only as set or not (`secretSet`; the user reads it in the web application).
  **`set_production_redirects { redirects }`** (`IDEMPOTENT_WRITE`) replaces the whole list, applied on
  the next publish.
- The writes map to `production_status` for the handover (`STATUS_TOOL_OF`).
- Specs: `tests/production-tools.spec.ts`, `remote.spec.ts` (the nine routes and their closed bodies).

## The generated app's sign-in is the owner console's own calls

Any host and any target (`toolHostHelper.anyHost`) — the IAM is the PLATFORM's, a local project's app
included; group `app-sign-in` in `PLATFORM_CATALOGUE.capabilities`; checked and rendered by
`iamToolHelper` (`tools/iam.ts`: `missing`, `grantBody`, `render*`; actions `APP_USER_ACTIONS`,
`APP_GRANT_ACTIONS`, `APP_ORGANIZATION_ACTIONS`, `APP_GROUP_ACTIONS`, `IAM_ROWS_SHOWN`, `IAM_EXTERNAL`
in `consts.local.ts`). Members `ConnectorApi.iam.{organizationUsers, permissions, setDefault,
grants.*, users.*, organizations.*, groups.*}` over `connect.iam.*` and `connect.account.iam.users`;
the bodies and answers are the library's owner-console types (`Iam*`, `@owlmeans/viable-common`). Every
tool takes `scope` (`ephemeral` | `production`, absent = the preview's client): a read sends it in the
query, a write — a removal included — in its body.

- Reads (`READ_ONLY`): **`app_users { projectId?, scope?, all? }`** (`all: true` = every end user of
  every app of the organization, read-only), **`app_permissions`** (definitions + tenancy flags),
  **`app_grants { profileId? | group? + entitySlug }`**, **`app_organizations { entitySlug? }`** (members
  of one when a slug is named), **`app_groups { entitySlug, group? }`** (members of one when a key is named).
- Writes: **`set_app_permission_default { permission, defaultClass?, entityScoped? }`**
  (`IDEMPOTENT_WRITE`); `DESTRUCTIVE`: **`manage_app_user { action: invite | update | remove }`**,
  **`manage_app_grant { action: assign | revoke, permission, profileId | group + entitySlug,
  resources?, mode? }`**, **`manage_app_organization { action: rename | add-member | update-member |
  remove-member, entitySlug }`**, **`manage_app_group { action: create | update | delete | add-members |
  remove-members, entitySlug, group }`**.
- **Grants restrict as well as grant.** Every subject (person or group) has its OWN blanket value per
  binding: granted, restricted, or absent (inherits). A whole-permission revoke (`blanket`/`all`, or no
  mode without `resources`) RESTRICTS a declared permission — the subject also loses what it inherits
  from a default class, a group or a bundle; `mode: inherit` (revoke-only) takes back only the
  subject's own value, so it holds what it inherits again; a `resources` revoke removes those ids only.
  `iamToolHelper.renderRevoke` words the result by that mode. The tool descriptions and the `mode`
  enum text say the same, and nothing here re-implements the IAM's evaluation.
- `app_grants` prints what is HELD and what a subject's own restriction withholds (`restricted: true`
  — listed, never held): the head counts them apart (`Grants (N held, M restricted)`), a restricted row
  ends `· restricted`, and `IAM_RESTRICTED_NOTE` closes a listing that has any. Origins print as
  given: `direct`, `default`, `group` (with `through`), `bundle` (a group's own listing: the names its
  bundles select).
- The platform's staff group (`IAM_MEMBERS_GROUP`, `managed: true`) keeps its members, bundles and
  existence: `manage_app_group` writes to them are refused by the IAM; its PERMISSIONS are the owner's,
  granted and restricted with `manage_app_grant { group }`. `renderGroup` and the `manage_app_group`
  description say exactly that — never "read-only".
- **Action-specific fields are checked BEFORE any call** (`iamToolHelper.missing`): an invite needs
  `email`, an update something to change, a grant exactly ONE subject (a person, or a group with its
  organization's `entitySlug` — never both), an `assign` no revoke-only mode (`REVOKE_ONLY_GRANT_MODES`:
  `all`, `inherit`), a group's update `title` or the WHOLE `bundles` list, the members' moves
  `profileIds`; **`remove` and `delete` need `confirm: true`**. A refusal is `isError` with nothing
  called. The contract's schema admits every mode on both bodies; the IAM refuses the revoke-only
  ones on a grant.
- A listing answered `external: true` prints `IAM_EXTERNAL` (the app's sign-in is managed in a console
  of its own), never "nobody". `refusalHelper` phrases `iam:group:managed:` (the staff group: members,
  bundles and existence the platform's, its permissions editable — placed ABOVE `iam-refused:`) and
  `iam-refused:` (a managed definition or member, the last owner, an empty organization); every tool
  runs in `answering`. The writes map to their read for the handover (`STATUS_TOOL_OF`). No
  staff-synchronization tool.
- Specs: `tests/iam-tools.spec.ts` (hosts, annotations, every refused shape with no call — revoke-only
  modes on assign included —, the calls made, `inherit` and records revokes, held/restricted counts and
  the `bundle` origin, the staff group's line, the staff-group and generic refusals), `remote.spec.ts`
  (scope placement, the account-base listing).

## What the browser streams is read by cursor

The browser's sockets have no connector twin; their content does, as three read-only cursor feeds
(group `feeds` in `PLATFORM_CATALOGUE.capabilities`, rendered by `feedToolHelper` in `tools/feed.ts`):
**`project_activity { projectId?, after?, limit?, wait?, detail? }`** and **`notifications { after?,
wait? }`** on any host, **`file_changes { projectId?, after?, wait? }`** on a cloud target. Members
`ConnectorApi.project.activity`, `account.notifications`, `files.changes` over `connect.project.activity`,
`connect.account.notifications`, `connect.files.changes`; answers `ConnectFeedPage { cursor, entries,
gap }` (`ConnectFileChanges` adds `watching`).

- **The cursor is ECHOED** in every answer's structured content (`cursor`, `gap`, `entries`), and the
  text ends with the exact call that reads on (`feedToolHelper.nextCall`: the same arguments, `after:
  <cursor>`, `wait: 20`). Without `after` a read answers the latest entries; an empty feed answers
  `CONNECT_FEED_START`. A `gap` line sends the parent to the domain status, never to a replay.
- `wait` is at most `CONNECT_FEED_WAIT_MAX_SEC` (20 s) — inside the 45 s deadline; the remote API gives
  a held read ten seconds beyond its wait (`feedTimeout`) and sends only the query fields named.
- `detail: thinking` adds the model's own words (coalesced excerpts); the default `progress` leaves
  them out. One line per entry, folded and cut at `FEED_LINE_MAX`; a toast is phrased from
  `FEED_TOAST_WORDS`, never shown as its marker. `file_changes` says when nothing watches the tree
  (`watching: false` — `preview_control { action: start }`).
- Every feed tool runs in `answering`. Specs: `tests/feed-tools.spec.ts` (hosts, annotations, the
  echoed cursor and the read-on call, the gap and empty answers, the toast phrasing, `watching`, a
  refusal answered, every kind one bounded line), `remote.spec.ts` (paths, queries, deadlines).

## The project settings are ONE record, and the platform is the only validator

`project_settings` and `update_project_settings` read and change what a person edits on the project's
control panel — the copyright line, the organization name, the Terms and Privacy links and the Google
tag — through `ConnectorApi.projectBranding(projectId, scope?)` and
`saveProjectBranding(projectId, patch, scope?)` (`connect.project.branding.get` / `.save`,
`ConnectProjectBranding` / `ConnectProjectBrandingSave` from `@owlmeans/viable-common`). Every
settings and configuration tool takes `scope` (`CONFIG_SCOPES`: `ephemeral` or `production`) —
production's own set, taken at its next Publish (`settingsHelper.settingsReach(target, scope)` says so).

- **A save is a PATCH.** `settingsHelper.settingsPatch` keeps exactly the settings the call named, trimmed; an
  omitted one keeps its stored value, and an EMPTY string is sent as given — for the Google tag that
  is the removal, for the others a value the platform refuses. A call naming none is refused locally
  and saves nothing. The answer is the merged record the platform stored, led by where the change
  shows (`settingsHelper.settingsReach`): a cloud preview is rebuilt, production takes it at the next Publish; a
  local project gets it in its `.env` and `run_local` builds with it.
- **`useOrganizationDefaults: true`** calls `copyOrganizationBranding` instead — ALONE: with any
  other setting the tool refuses before calling anything, so one call never asks for two pushes.
- **The connector states the rules and checks none of them.** `PROJECT_SETTINGS[].rule` is the web
  save's validation in words — never-empty copyright and organization; an `https://` address without
  credentials or a single-slash path on the application (`/terms`, `/privacy` are the generated
  pages); a `GTM-`/`G-`/`GT-`/`AW-`/`DC-` id or `''` — used by the tool description and by the
  refusal. A second copy of the check would be a second answer that drifts from the platform's.
- **A refusal names the setting and its rule.** The platform refuses a field with
  `AuthenPayloadError(<wire field>)`; the `authen:payload:` phrase answers a known setting with its
  label and rule and "Nothing was changed", any other field with a generic sentence. The tool runs in
  `answering`, so the refusal is its own `isError` result and is still logged.
- **The save attaches the connector first** (`ensureSession`), like a story mutation: it ends in the
  platform's configuration push, which for a local project is a `Configure` operation this connector
  answers.
- **A relative link is annotated, never "fixed"**: `/terms` renders as "the generated Terms page", so
  a parent does not rewrite it into an absolute address that points away from the generated page.
- **The credit is read here and switched elsewhere.** `ConnectProjectBranding.credit` renders as one
  line (`settingsHelper.creditLine`: hidden; shown with the request kept until the plan includes
  white label; shown and hideable; shown and not on the plan). `set_platform_credit { hidden }` →
  `setPlatformCredit` is its own gated route: a plan without white label is a `capability-required:`
  person refusal, phrased and notified inside the tool (`answering`). The patch never carries it.

## Configuration variables: a backend value is never shown

`project_configuration`, `update_project_configuration { backend?, frontend? }` (maps of
NAME → value; `configHelper.configBody` turns them into the wire's `ConnectConfigValue` lists, a side
the call did not name left out) and `recollect_configuration` (the platform's own model run) call
`ConnectorApi.config.*`; `configHelper.renderConfiguration` prints a backend variable as `set` /
`NOT SET` — never a value, even one an older platform sent — and a frontend variable with its public
value, then what still needs one. A save's answer names the variables set and never echoes a value.
Writes call `ensureSession` first. A refused name (`authen:payload:<NAME>` — malformed, named twice,
or already declared on the other side) reads as a sentence naming it.

## The organization's defaults

`organization_branding`, `update_organization_branding { organizationName?, copyright? }` (a PATCH,
trimmed; a call naming neither is refused locally) and `backfill_project_branding` call
`ConnectorApi.account.branding.*` (`settingsHelper.renderOrganizationBranding`). A project keeps its
own copy after creation: `update_project_settings { useOrganizationDefaults: true }` copies them in.

## The person's own records: inference, tokens, consents, the intent pickup

All `toolHostHelper.anyHost`, rendered by `accountHelper` (`tools/account.ts`); groups `inference`,
`access-tokens`, `privacy`, `intent` in `PLATFORM_CATALOGUE.capabilities`.

- `inference_settings { projectId? }` (read-only: the default, the attached or named project's
  override and its effective mode, whether the plan allows `local`) and `set_inference_mode { level:
  account | project, mode: cloud | local | inherit, projectId? }` (`inherit` = `null`, a project
  only; an account `inherit` is refused locally). Both end with `INFERENCE_REACH`: the setting is the
  default of the web application and connector hosts. A running stdio connector keeps its resolved
  mode until restarted; explicit `--llm` or `VIABLE_LLM` overrides outrank the account preference.
  A plan without the local mode is the
  `capability-required:` person refusal, notified.
- `list_access_tokens` (read-only, never a secret) and `revoke_access_token { tokenId, confirm }`
  (destructive, idempotent; revoking this connector's own token signs it out). No tool creates a
  token. A foreign id is phrased (`authorization:forbidden:token`).
- `privacy_choices` (read-only, the SAVED answers: given / not given / never answered / wording
  revised) and `withdraw_marketing_consent { keys | all }` (`all` reads the status and withdraws the
  given ones; both together refused). No tool gives a consent. An unknown key is phrased
  (`marketing-consent:unknown:`).
- `pickup_intent { code }` — the ref, or the whole `/start?ref=…` address (`accountHelper.intentRefOf`);
  answers the prompt and points at `create_project` once the user confirms. `viable-intent:expired:`
  and `viable-intent:throttled:` are phrased.
- Spec: `tests/account-tools.spec.ts`.

## Planning kits are described, then applied; the platform writes and rebuilds

A planning kit is a ready set of card types and status flows for one kind of work-management
product, which the platform writes into the target's common package (`PLANNING`).
`describe_planning_kits` (`ConnectorApi.project.kitDescribe(projectId)`, GET
`connect.project.kit.describe` → `{ kits: PlanningKitView[] }`) lists each kit's purpose, container,
types with their main flow and each flow's statuses; it opens no session. `apply_planning_kit`
(`project.kitApply(projectId, { kit, types? })`, POST `connect.project.kit.apply` →
`{ applied, skipped, warnings }`) refuses a call without `kit` locally, attaches the connector first
(`ensureSession`: the write is a file operation a local project's connector answers), runs in
`answering`, and answers what was written, left out and warned. `types` keeps those kit type keys;
omitted keeps all. Both are offered on every host, in the `planning-kits` capability group. The SDK
never renders the literals or rebuilds — the platform does, inside the 45-second ceiling.

## `describe_platform` also says what a generated application CARRIES

`PLATFORM_CATALOGUE.features` holds facts about the product the runs produce — the landing gate, the
generated Terms and Privacy pages, the consent-gated Google tag, the look, production builds without
preview scaffolding — rendered whole on every host under "WHAT A GENERATED APPLICATION CARRIES", with
only their `tools` narrowed to what the host offers. A parent that is not told the platform generates
the legal pages writes its own beside them. `describe_capabilities` ends with `GENERATED_SUMMARY`, the
same facts in one sentence, because it is read at the same moment by a parent that may never call
`describe_platform`; the two sit side by side in `platform.ts`. The pipelines' `stages` name the steps
a run can stop at (`landing` and `legal` in init, `landing` in story development).

## A balance, consent, confirmation or plan refusal is phrased for a person, and pushed through `notify`

`refusalHelper.personRefusalPhrase(e, retry?)` (`tools/refusal.ts`) phrases the refusals only a PERSON can
resolve — the three of `@owlmeans/viable-common` `connect/errors.ts` by `instanceof`, and the plan's
two by MARKER, because `CapabilityRequired` / `LimitExhausted` are declared in `@owlmeans/payment`,
which this package does not depend on — and answers `null` for anything else:
`capability-required:<param|param>` → `capabilityRequiredPhrase` (the feature named from
`CAPABILITY_LABELS`, the plan changed in Billing, nothing the parent does unlocks it) and
`limit-exhausted:<key>:<used>/<limit>[:<ISO>]` → `limitExhaustedPhrase` (the limit, how full, the
renewal day). Both also stand in `REFUSALS` for the stored-text path. Both `registerCatalogue`'s catch and the conversion tools' `answering` use it, so a
conversion's balance refusal reads exactly like any other tool's:

- `ConnectOutOfCredits` — rather than the raw `viable-connect:out-of-credits:...` marker, the tool
  result reads as a sentence: what it needed, what the account has, and a link to top up.
- `ConnectConsentRequired` — the EU spend consent: "Nothing was started", why (credits bought less
  than 14 days ago may only be used once a person expressly asks, the purchase still withdrawable up
  to the last day), the `consentUrl` to open and confirm in the browser, and that the call must NOT
  be retried automatically — only after the user says they confirmed (`refusalHelper.consentRequiredPhrase(url,
  deadline)`, shared with the stored-text entry below).
- `ConnectConfirmationRequired` — a conversion step that would use the plan's conversion or spend
  credits (`refusalHelper.confirmationRequiredPhrase(fields, retry?)`): "Nothing was started"; for a start, what the
  plan's conversion covers (free up to `cap` credits, the conversion limit; beyond it credit limits
  first, then topped-up credits; every stage quoted and asked first); for a stage, its estimate
  split ("580,000 from the conversion limit, 150,000 from the organization's credit limits, $2.40
  of topped-up credits" — credit limits as credits, topped-up credits as money) and what the limit
  has used and left. Then: tell the user exactly this, and only after they agree make the call it
  prints — never `confirm: true` on the model's own. Every variant names the conversion limit (a
  conversion with no plan unit "has no conversion limit").

Their fields travel packed into the message (only `type` and `message` survive the platform's
internal HTTP hop) and are read back with `finalizeUnmarshal()`. All three are also handed to the
optional `ToolDeps.notify?('warning', text)`, which a host wires to its own out-of-band channel —
the stdio `viable-mcp` host sends an MCP `notifications/message`; the platform's stateless `/mcp`
host has no channel and omits it, so `notify` is always best-effort and optional. Every other
error returns through `refusalHelper.refusalPhrase` and never calls `notify`.

**A conversion's confirmation is answered inside its tool, with the exact call to repeat**
(`confirming` in `catalogue.ts`): `convert_project` / `proceed_conversion` print
`<tool> {"projectId":…[,"decision":…,"note":…],"confirm":true}` — the project NAMED, because the
URL-configured host keeps no attachment between calls and a bare repeat of `convert_project` there
would file a second conversion (the start is what a confirmation stops; the create before it is
never repeated). Both take `confirm` (`z.boolean().default(false)`, described), sent only when the
parent passed `true`, and their descriptions explain the conversion limit (1,000,000 credits today),
the spend order and that a delegated conversion is never asked — so a parent can say it before it is
refused. A body that kept only the status (an older server, a proxy): a bare `api:client:status:428` to a call sent
WITHOUT `confirm` is answered with `refusalHelper.unconfirmedConversionPhrase(retry)` (the confirmation, and the
consent as what a second refusal of the confirmed call would mean); to a confirmed call it can only
be the consent and falls to `REFUSALS`. `serverInstructions` says the same in one sentence of the
workflow paragraph.

`proceed_conversion` also takes the person's edits flat — `name`, `description`, `specification`,
`vision`, `designSystem` — and sends the ones given nested as `update` (`PROCEED_UPDATE_FIELDS`);
the platform accepts them only with the decision that starts the extraction, and the printed repeat
call carries them too.

The integrations' refusals each have a sentence in `REFUSALS` as well: `github:not-connected`,
`github:not-published`, `oauth:invalid-or-expired-state` (the GitHub authorization),
`viable-domain:taken:` (a custom domain held by another project), `iam:group:managed:` (the staff
group's members, bundles or existence) and `iam-refused:` (the app's own sign-in refusing a console
change on its terms).

The same refusals also arrive where no class survives, and `REFUSALS` phrases them by marker:
`viable-connect:consent-required:` (a stored run error; the URL and deadline parsed from the
detail), `viable-connect:confirmation-required:` (`ConnectConfirmationRequired.decode` of the
detail, the generic "same arguments and confirm: true" repeat), `performance-consent-required` (the web refusal inside a planning `commit-failed:` or a
stored error — no URL, so "Billing in the OwlMeans web application") — both ABOVE the planning
markers, because the consent is what the person acts on — and, for a body that kept only an
incident id (`@owlmeans/api` `ApiStatusError`: an older server, a proxy), `api:client:status:428`
(the consent sentence) and `api:client:status:402` (the balance sentence).

## The session loop: a pull loop that never stops, a serial worker, and free to redeliver

`openSession` runs two loops. The PULL loop files model tasks and questions for the parent and hands
every local operation (`SlotCommand`, `Configure`) to the WORKER, which answers them **one at a time**.
Serial because the thing on the other end of a local operation is a filesystem the platform believes
it is the only writer of — two concurrent template writes into one tree is not a throughput problem,
it is a corrupted tree. Separate because a local command can take minutes (`bun install`), and a
model task the platform is blocked on must still be delivered meanwhile. An operation queued or
running on the worker is not queued again when it is redelivered. A pull that came back empty in
under `FAST_PULL_MS` (1 s) is followed by `EMPTY_PULL_PAUSE_MS` (1.5 s) of rest.

The task queue hands out the task with the earliest `expiresAt` first (a synchronous check expires
in seconds, a search in ten minutes, a run's call in forty-five). `take(waitMs, signal?)` is cancellable
and REMOVES an aborted waiter — a leftover one swallows the next item, held as outstanding and shown to
nobody — and `available(waitMs, signal?)` waits for a queued item without consuming it.

**A task past its deadline is WITHDRAWN.** The platform stops waiting at the operation's `deadlineAt`
(a delegated web search's ten-minute deadline, else the model call's forty-five) and deletes the
operation, so the session pushes each model task with a LOCAL expiry — what was left of the deadline at
delivery (`deadlineAt − (deliveredAt ?? createdAt)`, both the platform's own clock) counted from now on
this machine's, because a laptop's clock may be minutes off while the length of the wait is not.
`OpQueue.push(item, opId, expiresAt?)` keeps it; once it passes, the item leaves the queue AND the
outstanding set (`isWithdrawn(id)`; a redelivery is ignored, one arriving already past its time is never
queued). `next_task` stops naming it, `next_task { taskId }` and a late `submit_task_result` answer
`Task <id> was withdrawn …` (`TASK_WITHDRAWN`, `isError`, nothing sent; `SessionRuntime.taskWithdrawn`,
optional), and the platform would have ignored the answer anyway (`{ ok: true, ignored: true }` for an
operation it no longer holds). An item pushed without a time (a question) waits until it is answered.

Results are remembered by operation id. A connector that reconnects is handed everything still
outstanding, **including whatever it had already answered when the connection dropped**, and the
cached result answers it without doing the work again — re-executing a build or a model task because
an acknowledgement was lost is exactly the cost this avoids. A failed `submitOp` is logged, never
thrown: the operation stays in the platform's store and is redelivered.

Model tasks are **not executed here at all** — they are the parent agent's to run in its own clean
subagent, and what the loop owes them is delivery. The operation id is kept beside each task and
never shown to the parent: a parent that could name one could answer an operation it was never
given.

**A connector that performs no model calls says so once per task.** `openSession({ modelTasks:
false })` (a plugin edition; `true` when absent) never queues a `ModelTask` op for the parent: it is
answered `ok: false` with `ConnectOpErrorKind.Unavailable` ("this connector does not perform model
tasks") — fatal for the run, so no retry ladder runs against a connector that never will —, logged
and counted in `opsFailed`; a redelivery is answered from the result cache. Questions are still put
to the person.

A local operation that fails reports `ConnectOpErrorKind.Refused`, never `Unavailable`. The
connector ran and could not do the thing; `Unavailable` tells the platform to give up on a run that
is fine.

**The pull long-poll is the only transport.** It works through every proxy and needs no
reconnection logic, and the URL-configured host opens no session at all, so it never pulls. The
contract declares no connector socket, and `SessionStats.transport` is `'pull'` or `'none'`;
presence is refreshed by every pull and every submit.

## An answer is READ in the shapes models produce, not only the one asked for

The tool-call instruction asks for a JSON array and models mostly comply — but a single call comes
back as a bare object often enough, and some wrap the array in `{tool_calls: […]}`, that assuming
the array is a defect rather than strictness. The reference driver cast straight to an array, so a
bare object threw `parsed.map is not a function`; the TypeError was handed back AS the answer, the
model ladder read that as a bad answer and asked again with feedback that said nothing about what
was wrong, and the story failed with `retry-exceeded` having never been told. `toolCallsOf` accepts
all three shapes and still throws for an answer carrying no call at all — an empty answer is a bad
answer, and the retry is the right response to it.

The same rule is why `makeTaskEnvelopeModel(task).parseTaskResult` refuses with a described reason rather than a stack trace:
whatever comes back becomes a model's next prompt, so it has to be readable by one.

## A redelivered model task must NOT be handed over twice

The platform redelivers every unanswered operation on each poll — that is what makes a connector
restart cost a round trip instead of a run, and for a slot command it is free because the result
cache answers it. A MODEL task is different: it is answered by a parent agent in tens of seconds,
and every poll during that window used to queue another copy. The parent then ran the same task
over and over — real model calls, paid for by the user, thrown away — while the job stayed blocked,
because only the first answer routed to a live operation and every later one reported that no
operation was waiting.

`TaskQueue` therefore remembers every task id it has handed over and ignores a second delivery of
one, keeping the memory after the task settles so a redelivery that raced the platform's deletion
is ignored rather than answered again. The operation id IS refreshed on a redelivery, because the
answer must route to the operation the platform is currently waiting on. `push` returns whether the
task was accepted, and `tasksDelivered` counts only accepted ones — a counter that grew per poll
would make a stuck run look busy.

## The task envelope is text for a model to act on

The reader is a language model working from a tool result, so it must be able to act without a
schema in front of it. Everything it must do is stated **in order and before the material** — how to
run it (in a clean subagent, per harness), what to call afterwards (`submit_task_result`, with the
id spelled out), and what shape the answer takes — so a model that stops reading early has still
read the instruction. The task id appears at the top and in the follow-up call because it is the
only thing that routes an answer back: a parent that paraphrases the rest but copies the id still
works. A retry says which attempt it is and why the previous answer was refused. Harnesses differ
only in the isolation mechanism, never in what is asked; `Other` gets the request stated rather than
mechanised. The OUTPUT SCHEMA and a tools task's TOOLS are written as compact JSON, never indented: an
action protocol's schema is the union of every tool's arguments, and indented it was the largest part of a
task, past what a coding agent shows of one tool result. Record-interaction tasks preserve their complete system instructions and JSON answer
schema, including host/parent bindings and `selectionComponents`, through every harness. They need
no navigation-specific MCP arguments: guided story tools and direct free flight share the platform's
record-placement and wiring capabilities.

For Codex, the parent gives a fresh `viable-worker` only the task's system prompt, then its
conversation, then the requested result shape: the outer handoff instruction and
`submit_task_result` call are parent-only. It passes that final response through unchanged, but must
preserve the mode: a `text` task returns the requested source or text and never a JSON tool-call
array; that array belongs only to `tools` mode.

**A `search` task is the one whose worker uses a tool — and must.** `ModelTaskMode.Search` (handed only
to a session advertising `ConnectExecutor.WebSearch`) is rendered with `mode: search`, the
`SEARCH_RULE` block right under the header (before HOW TO RUN, so an early stop still sees it),
`SEARCH_HANDOFF` after the harness's HOW TO RUN, `SHAPE[Search]` and the OUTPUT SCHEMA. Every other mode
keeps the worker tool-less and never mentions a search. `SEARCH_RULE`, verbatim:

```
WEB SEARCH TASK — the worker MUST search the web with ITS OWN web search tool. This is the one task
kind in which a tool is allowed: the web search tool, and the web fetch tool to open a result whose
snippet is not enough — nothing else, no files. Search for the query in the CONVERSATION within the
limits it states (searches, sources, domains, location), then write the answer from the pages found.
Name only pages the search actually returned, by their http(s) URL — never a page from memory. A
worker with no web search tool answers {"unavailable": true} and nothing else.
```

The answer is parsed exactly like a `json` one (one object, unfenced, checked against the task's own
`outputSchema`) and submitted as a `json` result — the result route's kinds are unchanged. The
reference driver (`makeModelTaskDriver`) has no web search: it answers a search task
`{ unavailable: true, reason }` without asking its model.

**`makeTaskEnvelopeModel(task).parseTaskResult` refuses a malformed answer locally**, and returns a `problem` rather than
throwing. The refusal is worth more than the parse: an answer that reaches the platform malformed
costs a whole retry — another task, another subagent, another wait — while one caught here is a
sentence the parent can act on immediately, with the subagent's context still open. It unfences,
rejects an array or a scalar in `Json` and `Search` mode, and rejects a tool name the task never offered.

A task is handed out ONCE, and the platform then waits on it until its deadline (45 minutes for a model
call, 10 for a search). So the loop has to survive a parent that lost the envelope — a compacted
conversation, a subagent that died before answering. `next_task` takes an optional `taskId` that re-reads a task already handed out, and when
nothing new is queued but something is unanswered it NAMES the outstanding ids rather than re-handing
them: re-handing would have a parent whose subagent is still working run the same task twice. A
refused answer keeps the task outstanding for exactly the same reason.

## Extension tools come from the host, never from this package

The catalogue is closed over what the SDK itself implements. A hosting process that offers more —
the stdio connector adds `describe_harness` and `install_harness`, which write a coding agent's
instruction, subagent and MCP files — hands them in as `ToolHost.extensions`. `catalogueHelper
.visibleTools(host)` appends them to the catalogue and filters both by `availability`, so
`registerCatalogue`, `renderPlatform` and `serverInstructions` treat an extension exactly like a
built-in tool; a host that passes none offers none, and the platform catalogue's `harness` group
renders as absent there. A group may name a tool only the catalogue or `EXTENSION_TOOLS` knows —
`platform.spec.ts` holds that line. This package never imports a host's extension: the SDK is
public, the agent-setup pair is not.

## A profile changes how a host PRESENTS the catalogue — and with none, nothing changes

`ToolHost.profile` (`ToolProfile`, `tools/profile/types.ts`) is how a store listing or a vendor
plugin offers the catalogue: pure data (`hidden`, `splits`, `presentation`, `reportClient`) plus
two functions (`instructions`, an optional `text` rewrite). `makeToolProfileModel(profile?)`
(`tools/profile.ts`) holds the mechanics, and every member is the identity when there is no
profile. `ToolHost.client` names the edition the host is.

**No profile = byte-identical output.** `tools/list` (no `outputSchema` key — a registered config
is exactly `title, description, inputSchema, annotations`), the instructions, `describe_platform`
and every result stay what they always were; published hosts and the platform's `/mcp` depend on
it. A change that alters any of them without a profile is a regression, whatever it adds.

Under a profile:

- **`visibleTools` applies it after availability**: a hidden name is dropped, a split tool is
  replaced IN PLACE by its variants, then a tool's OWN `presentation` entry overrides its title,
  description and annotations. A variant (`ToolSplitVariant`) is a tool of its own — name, title,
  description, annotations, the base input narrowed to its `fields` (the split argument never
  offered) — whose run is the base tool's with the argument fixed, whatever the call sent.
- **A declared shape is always answered.** `presentationOf(tool)` is the tool's entry; a variant
  inherits its base's `output` and `present` unless its own entry declares an `output` (a base
  presenter is never paired with a variant's own schema). `registerCatalogue` passes `outputSchema`
  only for a declared `output`, and a SUCCESSFUL call of such a tool always carries
  `present(structured ?? {}, args)` (args with the variant's fixed action) — the MCP server refuses a
  success without its declared structure. A refusal (`isError`) never carries one; a tool that
  declares no `output` keeps only its text. A presenter that throws is a defect: the answer is its
  text as `isError`, logged.
- **The text rewrite reaches every string the profile answers**: each text part, every string of
  the presented structure and what `notify` pushes. Tools in the rewrite's raw set (`read_file`)
  answer a file's content untouched.
- **The instructions are the profile's** (`profile.instructions({ host, offered })`, given only
  the names actually offered). `renderPlatform` names a catalogue tool by `namesOf` — none when
  hidden, the variants when split — so a hidden tool is never named.
- **`reportClient`**: `session_status` appends `statusTextHelper.renderClient(await api.client())`
  — the kind, version and door, and that it never performs the platform's model calls where it may
  not — and answers `{ client }`; a platform that cannot say (or a failed read, logged) is `null`.

## The listing profiles

`tools/profile/listing.ts` builds every listing with `makeListingProfile(opts)` and exports four:
`listingProfile` (the hosted listing), `claudeListingProfile` and `openaiListingProfile` (the vendor
endpoints' own objects over the shared listing tables — a rule for one vendor goes into its own
profile, never into the shared tables) and `localPluginProfile` (the stdio plugins: a local target, the workspace
paragraph added to the preface). Where each part lives:

| Part | File (under `tools/profile/`) |
|---|---|
| `LISTING_HIDDEN` — `describe_capabilities`, `describe_harness`, `install_harness`, `set_inference_mode`, `inference_settings` (`next_task` / `submit_task_result` never appear: a listing's llm is cloud) | `consts.ts` |
| `LISTING_SPLITS` — `custom_domain`, `preview_control`, `production_control`, `manage_app_user`, `manage_app_grant`, `manage_app_organization`, `manage_app_group`, one tool per `action` (`attach_custom_domain`, `start_preview`, `restart_production`, `invite_app_user`, `assign_app_grant`, `rename_app_organization`, `create_app_group`, …) | `listing/consts.local.ts` |
| `LISTING_TOOLS` — every offered tool's annotations, and its title and description where they differ | `listing/consts.local.ts` |
| The output schemas and presenters of the work domain and of the platform domain | `presentation/work.ts` (+ `work/`), `presentation/platform.ts` (+ `platform/`) |
| `session_status`'s `{ client }` shape; the merge of all of them | `listing/presentation.ts` |
| The text rewrite (`makeListingTextHelper(splits).rewrite`) and its rules | `listing/text.ts`, `listing/consts.local.ts` |
| The preface and the instruction rules | `listing/consts.local.ts`; the base text `tools/instructions.ts` |

Rules every listing holds (`listing-profile.spec.ts` pins the sets):

- **Annotations by behaviour**: destructive = may overwrite, delete, replace or rewrite code or data
  (an update, a regeneration, a develop, a discard, a revocation, a stop that ends a running thing);
  idempotent = a second identical call changes nothing more — starting paid model work again or
  adding a record never is; openWorld = an effect outside the person's account (the live production
  site, a custom domain, GitHub, a person invited by e-mail, an external repository read).
- **Descriptions say what spends credits and what repeats**, and carry nothing a listing may not:
  no recommendation over writing by hand, no delegated mode, no task loop, no harness.
- **Every offered tool declares an output** except the text-only ones (`describe_platform`,
  `delete_story`, `answer_question`, `stop_local`); a presenter keeps internal ids and timestamps
  out unless a follow-up call needs them, and always yields what its schema accepts.
- **Instructions**: the preface (what OwlMeans does, credits, confirmation, billing in the web
  application — plus the workspace note on the local plugin) stands in for the base text's opening
  paragraph, the rest is `instructionsHelper.compose(host, { namesOf, recommend: false })` naming
  only offered tools, then the instruction rules.
- **Text**: a split tool's call hint becomes its variant (`custom_domain { action: attach, … }` →
  `attach_custom_domain { … }`), a bare mention the answering variant (or every variant), a top-up
  or billing link and its call to action "managed in the OwlMeans web application", and `next_task`
  `project_status`.

## The executor is the publisher's job, on somebody's laptop

`makeLocalSlotExecutor(dir)` answers the platform's slot commands against a directory here. The
dispatcher is the publisher's, switch for switch: the platform's remote helpers parse the ANSWERS
and cannot tell whether a pod or a laptop produced one, so an ordinary failure comes back in the
same shape ("error text or null"), and only an unknown command — a protocol fault rather than a
project fault — escapes as an exception. Everything is resolved per call rather than closed over,
because a re-initialization replaces the tree under a running connector. The integrity verdict is
forgotten after every command that changes the tree, and reads the tree in the manifest's two passes
exactly as the publisher does (`targetIntegrityHelper.collectTargetFiles` + the `sources/` listing,
taken for every V2 tree) — so a tree verified against its record (split into apps, or
naming an adopted package) runs here as it builds in a slot, a package nobody recorded is checked for
install hooks, and a clean core-only tree answers the one-pass report byte for byte
(`tests/executor-integrity.spec.ts`). The executor builds the layout's own libraries (`LAYOUTS`), never
a recorded package.

It also answers the test commands — `CheckJobStart`/`Status`/`Stop` (a test level as `bun test`, or the
`viable:diag` script) and `TestStackUp`/`Status`/`Down` (the hermetic stack a job runs against) — with
the answers a test-enabled publisher gives, composing every command itself (a target's `test:*` scripts
never run); `opts.tests` is what the hosting process hands over (preload, model relay and its release,
identities). Their rules: parts [test-commands](parts/test-commands.md) and [test-stack](parts/test-stack.md).

Rules for the local executor:

- **Its own lines never reach stdout.** A stdio MCP server's stdout is the protocol. The executor's
  lines (a command executed at `debug`, a job or a stack started, ended, failed at `info`/`warn`) are
  structured — a message and its fields, a failure as the `error` field (the `Error` itself, never
  its string) — and go to the host's line callback (`opts.log`, one `message name=value …` line each,
  an error by its redacted message) when one is given, else through `@owlmeans/log` under scope
  `viable-sdk:executor`, pinned to stderr (`logger(scope, base, { stream: 'stderr' })`) whatever the
  process's stream. `makeSdkContext` puts the whole connector process on stderr (`cfg.log.stream:
  'stderr'`), so the console override and every library's `info` line stay off stdout too
  (`tests/executor-log.spec.ts` runs a connector process and asserts an empty stdout). Never write
  `console.*` or `process.stdout`/`process.stderr` for a diagnostic.

- **The local browser environment defaults `APP_UNSECURE` to `true`** so its generated client
  calls the HTTP web proxy. The web `.env` can override this default; root backend secrets never
  enter the browser environment. The platform's local configure uses the web port for both
  `FRONTEND_PORT` and `BACKEND_PORT`, with `/api` proxied to the backend port.

- **A person is asked for a database and a queue store, never for the platform's settings.** `REQUIRED_ENV_KEYS`
  (`OIDC_ISSUER_URL`, `OIDC_CLIENT`, `OIDC_SECRET`) are written by the platform's configure push; while one is absent the
  setup report names it in `settings`, the guide prints `LOCAL_SETTINGS_ABSENT` (wait, never ask, never write one) instead
  of calling the project ready, `run_local` refuses, and the presented `missing` carries `settings`. No text of these
  tools tells an agent to ask the user for such a name (`tests/setup.spec.ts`).

- **Every child starts from `childEnvHelper`'s allow-list, never from the host's whole environment.**
  A developer's shell or a library host holds the LLM proxy's secret, registry passwords and provider
  keys; a generated app, its tests and the model they reach see none of them. `compose(extra)` takes
  `TEST_CHILD_ENV_KEYS` by name (`PATH`, `HOME`, `USER`, `SHELL`, `TERM`, `TMPDIR`, `TZ`, `LANG`, `CI`,
  the TLS trust locations, `NODE_ENV`, `NODE_OPTIONS`, …) and `TEST_CHILD_ENV_PREFIXES` (`LC_`, `BUN_`,
  `XDG_`, `PLAYWRIGHT_`), drops every name `TEST_CHILD_ENV_DENIED` matches (`LLM_PROXY_*`, `OPENAI_PROXY_*`,
  `BUN_CONFIG_*`, `NPM_CONFIG_*`, secrets, passwords, tokens, `*_KEY`, credentials, `*_AUTH`), then lays
  the caller's values over them as given (`undefined` removes one). The boot check, the run state's api,
  app and worker children, the test stack's servers and the check jobs use it. Every shell command run
  in the tree (`spawnHelper.runCommand`/`runScript`: `Bun`, an install, a type check, a target script)
  uses `composeCommand(options.env)`, which also passes the registry's location
  (`CHILD_ENV_REGISTRY_KEYS`: `BUN_CONFIG_REGISTRY`, `NPM_CONFIG_REGISTRY`, `npm_config_registry`) while
  its value is an http(s) URL with no user or password — an install still resolves through a local
  registry, and every other registry setting stays denied. Both pass the proxy settings
  (`CHILD_ENV_PROXY_KEYS`: `HTTP_PROXY`, `HTTPS_PROXY` and their lower-case forms; `CHILD_ENV_NO_PROXY_KEYS`:
  `NO_PROXY`, `no_proxy`) — a proxy's `user[:pass]@` is stripped, a value with no host left is dropped —
  so a child behind a proxy still reaches the network without its credentials. What a child needs beyond the allow-list is
  handed over on purpose: `backendEnv` (the tree's `.env`), the stack's and the test variables, and a
  command's `options.env` (a runtime probe's input; `options.subproject` picks the working directory,
  and the parent process is never changed). Git commands are the one exception: they keep the
  inherited environment (`GIT_TERMINAL_PROMPT=0`) for SSH agents and credential helpers.
  `executor-child-env.spec.ts`, `executor-shell.spec.ts`.
- **`ports` shifts every port by one offset** — the executor's, the shell helper's, the env's, the run
  state's and the local run's (`LocalPortOptions`, `targetPortsHelper.plan(offset)`), so several targets
  run side by side on one machine, one block each; absent or `0` composes every environment, record and
  answer byte for byte as without the option. The plan: part [test-commands](parts/test-commands.md).

- **`makeTargetEnvHelper(dir).backendEnv` reads the root `.env` and `.frontendEnv` the web package's own — the file split IS
  the leak boundary.** The publisher has an allow-list (`frontendEnvVars`/`frontendSecrets`); here
  the two files are never merged in either direction, because `FRONTEND_ENV_KEYS` announces
  everything in the frontend set to the bundler and a merge would compile `OIDC_SECRET` and
  `DATABASE_URL` into a bundle every visitor downloads.
- **`Discard` passes `git clean -fd -e .viable`.** `.viable/connect.json` is untracked until someone
  commits it, and a discard that swept it leaves a tree no later session can recognise as a platform
  project at all.
- **`Changes { since? }` answers the publisher's `SlotGitChanges`, path for path and oid for oid.**
  `diff --name-only --no-renames -z <base>` ∪ untracked non-ignored, sorted, each hashed by ONE
  `hash-object --stdin-paths` (`null` = deleted), capped at `CHANGES_LIMIT` (`@owlmeans/git`'s
  `GIT_CHANGES_LIMIT`, 2000) with `truncated`; `files: null` when there is no commit yet — this
  executor makes no baseline commit, so a fresh directory answers that — or `since` is not a
  resolvable object id (`COMMIT_HASH_RE`).
- **The always-keep list must not leave empty parent shells.** A wipe keeps `.viable`, `.env`, the
  web package's `.env` and `.git` whatever the caller asked, so a directory holding a kept path is
  walked and pruned rather than removed — and a keep that was not there (the web `.env` every
  project without local branding lacks) must not leave the walked directory behind as a skeleton the
  install then lands in.
- **The binary pair is the publisher's, shape for shape.** `WriteBinaryFile { filePath, base64 }` →
  `{}` takes strict padded base64 of at most `SLOT_BINARY_MAX_BASE64_CHARS`, writes beside and
  renames over; `ReadBinaryFile { filePath }` → bare `{ base64, size }` reads a REGULAR file of at
  most `SLOT_BINARY_MAX_BYTES` (the write's own ceiling, from `@owlmeans/viable-common`). A symlink
  that resolves out of the project is a `SandboxPathError` — the name is confined, then what it
  resolves to; a directory, an oversized file or a bad payload is a `FileCommandRefused`; a missing
  file is the filesystem's ENOENT. `executor-binary.spec.ts` drives both through the dispatcher.
- **The source commands (`SearchSources`, `ReadRange`, `HashFiles`, `WriteFileIf`, `ApplyEdits`) have one core, `source.ts`**,
  its text rules viable-common's `sourceTextHelper` (`executor-source.spec.ts`). Paths go through `TreeFileHelper.within`; every
  change of a file, plain writes included, through its `exclusive`, so nothing lands between the compared hash and the write.
- **Where a search may go is viable-common's `searchScopeHelper`**, shared with the engine's fallback and in-memory files: no installed
  or built folder, except inside ONE package named as a folder (`node_modules/<name>`), whose `build` is all there is to read.
- **A caller's regular expression runs in a child process that is killed** (`source/pattern-probe.ts`): Bun cannot terminate a
  worker inside one, and answers "no match" when it gives up. An undecided file is `skipped` and the answer `truncated`.
- **`RuntimeInfo` lists `LOCAL_RUNTIME_CAPABILITIES`** (`source-tools`), never `tests`: the platform would verify cards here.
- **An absolute path from elsewhere on the machine is re-rooted inside the project**, not refused —
  the publisher's own behaviour, kept deliberately and pinned by a test. Concatenating it onto the
  root instead builds a shadow tree: the write reports success, a later read of the same name
  resolves to the untouched original, and the change looks silently ignored. `resolveInProject`
  (exported as `confineToProject`) then compares the fully resolved path to the root — confinement,
  not sanitization, and applied on **every** fs call rather than a `..`-to-`.` replace at one caller.
- **`run/state.ts` sits below both the shell commands and the run**, so the three do not form a
  cycle: `DbSync` bounces the api child, `DbSync` is a shell command, and the shell commands are
  reached through the executor the run is built on. Everything that touches a child process lives
  there, and the run record is a file because the processes outlive the call — and, on a restarted
  connector, the process — that started them.

## Attaching a session is what writes the project marker

`.viable/connect.json` is how a connector started in a directory tomorrow knows which project it
is, and `attach_project` finds a project by its directory through it. It was declared, read at MCP
startup and documented in `mcp.md` before anything wrote it — a marker nothing writes is a lookup
that always misses.

`openSession` writes it when the session names a project and a directory, which is the moment the
directory becomes that project's. Best-effort and idempotent: a session that works is worth more
than a note about it, and it is skipped when the marker already names the same project. It holds
no secret and is meant to be committed, which is why the API URL and the slug are in it and the
token never is.

## The managed block yields to every key the user assigned

A `.env` gives the LAST assignment of a key and the platform's block is appended, so a platform line
silently outranks whatever the user wrote above it. That made the documented promise — everything
outside the block is yours — false for the one value the platform cannot supply: `DATABASE_URL`, the
line the setup guide tells people to write. The application connected to the placeholder no matter
what its owner put in the file.

`makeProjectEnvHelper(dir).writeEnv` therefore reads the file with the block cut out, and replaces any block line assigning a
key the user already assigns with a comment saying so. The rule is about VALUES, not lines: a key the
user has not claimed is still the platform's to set, and a key they later delete goes back to the
platform on the next push.

## The two services a local project needs are ASKED for, never assumed

The platform provisions nothing on somebody's own machine, so a database — and, for a project with a
worker, a queue store — is the one thing it cannot supply and must not guess. `local_setup_guide`
reports what the machine already provides and, where something is missing, returns a QUESTION with
three answers: the user already has one, wants one installed here, or wants a free hosted plan.
Guessing means either a container on somebody's machine they did not ask for, or a connection string
invented for a database that does not exist — and the second surfaces minutes later as a boot error
about a connection, which sends the reader looking for a database rather than for a typo.

`set_local_service` records what they answered: it writes the value into the project's own half of
the `.env`, replacing that key rather than appending a second copy, and PROBES it immediately, so a
string that does not connect is caught while the user is still in the conversation. A credential
never reaches the marker, a harness configuration, or the platform, and the guide warns when the
file is not git-ignored.

## A detached child outlives the connector, so the port is RECLAIMED before it is used

Every target process is spawned detached — that is what keeps a build from dying with the tool that
started it — and detaching is also why a connector killed mid-run (a host restart, a Ctrl-C, a
crashed test) leaves one alive. What survives holds port 3000, and the next attempt fails with the
TARGET's own "the api port is already in use", which reads as a defect in the generated app rather
than as a leftover.

Two rules, both ported from the publisher because a laptop needs them more than a pod does:
- `spawnHelper.killGroupAndWait` never returns early on the child's own exit code. The child is a shell wrapping
  `bun`, so a signal the shell dies from leaves `bun` alive while `exitCode` says gone; the wait
  polls the GROUP instead of the child's exit event.
- `spawnHelper.reclaimPort(port, marker)` runs before a spawn as well as after one, and kills only a
  process that carries the script AND the marker (`--viable-api`, `--viable-worker`,
  `--viable-boot-check`, `--viable-app=`, `--viable-test=`) AND holds the LISTEN socket on that very
  port (the socket's inode in `/proc/net/tcp{,6}`, found among `/proc/<pid>/fd`). Never a port alone —
  a process this connector did not start is not its to signal — and never a marker alone: reclaiming
  sends SIGKILL, a marker on its own matches any command line that mentions it, and another port
  block runs the very same command lines beside this one. With a third argument, `root`, it kills only a process working
  inside that folder: ANOTHER PROJECT'S boot check or test stack runs the same command line on the same default port and
  is at work, not left over. The boot check and the test stack always pass it. It answers `false` when the port stays busy
  with nothing of ours holding it; where `/proc` cannot be read nothing is reclaimed.
  `killPidGroupAndWait(pid)` is the group wait for a process known only by its pid (found by its
  marker after its spawner is gone). `executor-ports.spec.ts` pins two blocks side by side.
- A port somebody else holds is no fault of the application: the boot check and the test stack go on to the next of
  `PORT_SHIFTS` (`executor/consts.local.ts`), and a check that finds all of them taken answers `Boot check skipped: …`.

## Running the generated app locally

`makeLocalRunHelper(dir).runLocal` builds and starts the api, the worker (when the project has one) and a local server that
holds the web port and proxies `/api` to the api process on the same origin — the generated app's
configuration assumes one origin, and splitting them across two loopback ports would put its CORS
setup in the path of a developer's first page load. There is no respawn ladder, no reconciler and no
health route: a developer watching their own terminal is the supervisor. What IS reproduced is the
shape — the same ports, the same argv marker, the same environment, and the same "port ownership is
the only proof" rule about restarts. Nothing from the publisher's public-hostname policy (robots,
CSP, the preview error reporter, the build-state header) is reproduced: a loopback address has no
reputation to spend and no crawler to answer.

**A split project runs every app on the one web port.** `makeLayoutHelper(dir).apps()` reads the
target's topology record (`.agents/memory/topology.md`, `appMapHelper.fromTopology`; v1, no record or
a broken map ⇒ `[main]`); `apiPath(app?)` / `webPath(app?)` resolve an app's packages (main's are the
layout's). The full `Build` builds every other app's api and web after main's (`Build { app }` one
app), each web with `targetEnv.frontendEnv(app)` (its own `.env`, `BASE_URL=/<mount>`,
`BACKEND_BASE_URL=<mount>/api`); each other api starts with `backendEnv(app)` (`appMapHelper.apiEnvOf`)
on `3000 + 10·index` (plus the `ports` offset) under the argv marker `--viable-app=<name>` — never `--viable-api`, so main's
reclaim never takes a sibling. `createLocalServer(getWebDir, { apps })` routes by the longest prefix:
`/<mount>/api(/…)` proxied with the path kept, `/<mount>(/…)` from that app's `dist` with the SPA
fallback, `/` main's; one app (or none listed) is served exactly as a one-app tree. **A connection
upgrade is carried as a request is**: a WebSocket under an api's path is tunnelled to that api byte for
byte (the `upgrade` event, the request repeated with the api's own host, the two sockets joined), one
anywhere else is closed at once, and `close()` ends the tunnels still open. A proxy that carries
requests only leaves every socket hanging unanswered — the app then waits out its reconnect budget on
each thing it does over one: a planning write waits for its commit socket first, fifteen seconds in
every browser test of a hermetic stack (`run-serve-socket.spec.ts`). The run record
holds `api` (main's) and, only when split, `apps` (every app with its api); `localStatus().apps` and
`local_status` give one line per app. `run-apps.spec.ts` pins it.

`run_local` refuses to start a project whose `.env` is still missing a required key, because an app
launched without a database URL fails at boot with a message about a connection, which sends the
reader looking for a database that was never configured.

## Tests

In the `@owlmeans/viable-sdk` package directory, `bun x tsc -p tests/tsconfig.json --noEmit` checks the SDK sources and all test typings.

`bun test ./tests` — offline: the envelope and its parser (`search-envelope.spec.ts`: the search rule
under the header for every harness and in no other mode, a search answer and the refusal parsed as
`json`, prose / a non-http source / too many sources refused, the reference driver's refusal), the
tool catalogue and its extension seam,
the `registerCatalogue` out-of-credits, consent and planning-refusal phrasing and `notify` wiring
(`mcp-catalogue.spec.ts`; the consent marker, the bare 428/402 statuses and a consent inside a
commit failure in `catalogue.spec.ts`; the conversion confirmation — schemas and descriptions, the
start and stage phrasing, the repeat call naming a freshly filed project, the stored marker, the
bare 428 either side of `confirm`, the confirmed call's balance and consent refusals and the MCP
boundary — in `conversion-confirmation.spec.ts`; the batch, stop and steer tools — attach order, codes
resolved to card ids, the batch rendering and each final status's `next:`, cancel-then-stop, no call
without `confirm`, only the named stop fields, the stopping/steerable status lines, the three
refusals at the MCP boundary and the two stages in the batch and stop descriptions — planned and designed
stories batched, a stopped design ending design-failed and a stopped development designed — in
`run-control.spec.ts`), the executor's files/git/layout rules, and the marker + managed-`.env`
block. The story tools run over a REAL `@owlmeans/server-planning` service (memory store, the Viable
types and flows, one plugin standing in for the platform's format seam) built in `tests/context.ts`,
the landing mark included; the settings, configuration, credit, organization (`configuration.spec.ts`:
no backend value printed, the maps sent as lists, the white-label refusal phrased and notified, the
defaults copy alone, the remote routes and scopes) and planning-kit tools over a recorded `ConnectorApi` (order of
session and save or apply, the patch or kit body sent, the phrased refusal). `platform.spec.ts` pins that every tool a
pipeline, feature or group names exists, every tool is in exactly one group, every group has its
`absent` sentence, and `serverInstructions` names a tool of every group a host offers and none it hides; `planning-wiring.spec.ts` pins
the planning aliases and paths a context binds, and `remote.spec.ts` drives the remote facade, the
settings and the kit routes through a captured transport to pin their paths and deadlines, and pins that the remote
`ConnectorApi` has no member without a connector route (the `files`, `sandbox`, `slot` and `cards` members by
name) and every connector alias is bound, and that a
delegated create keeps the tool deadline and sends its `sessionId`. `materials-tools.spec.ts` pins the
upload's availability per host kind and mode (and that instructions and `describe_platform` name it only
there), and drives `create_project_with_files` over the REAL remote `ConnectorApi` through a captured
transport playing the platform: refusals reported before anything is sent, the announcement, each file's
bytes streamed, the seal, a refused seal drafting with what arrived, the delegated attach before the first
file; plus `list_materials` / `read_material` and the members' routes; the batch tools — a card's files
attached, read and removed (confirm, absent path, the locked refusals), a request and a steering message with
files, the older platform's 404 — and their routes. `call-collect.spec.ts` drives the
transport through the same captured client (`captureTransport` replaces the context's API CLIENT, so
the SDK's transport stays in front): the header only in the delegated mode and only on writes (the
always-collected calls in every mode, Run all's proposal the one GET), a reused id, pending → collect → settled for a connector call and a planning execute, a settled error
rethrown as its class, `lost` → `ConnectCallLost`, a dropped hop retried, ordinary answers untouched,
and the handover over a call that went pending. `catalogue.spec.ts` also pins the story moves
over the real planning service (order, the refusal, a late commit; `develop_story` landing a planned story
in design and a designed one in progress; `reset_story` returning one in progress to designed and refusing a
designed one), `delete_project`
(no call without `confirm`, the required `projectId`, release → detach → destroy only for the attached
project), the annotations (declared everywhere, the destructive set, passed through `registerCatalogue`)
and the plan and integration phrasings, the cloud-only file and preview tools on both hosts with
`list_slots` everywhere, `list_files`'s kind switch (the category only with `meta`), `write_file`
attaching before its save and naming a failed rebuild, `delete_file` making no call without
`confirm`, each `preview_control` action's member, and the protected-file and missing-workload
phrasings; `file-write-tools.spec.ts` the started change over a fake API and a fake clock — the three
routes' paths, bodies and deadlines, saved answered byte-identical to the released save, still building
or queued at the bound (not an error, the operation named), every read ending inside the bound (held,
unheld, dropped at its deadline, a slow start), a typed refusal phrased as the released save's, the
unexplained failure, lost and expired, the 404 fallback asked once and never after a start, the delete
twin, and `file_operation_status` per state; `conversion-confirmation.spec.ts` the proceed edits nested as
`update` and repeated in the confirmed call; `remote.spec.ts` the delete route. `handover.spec.ts` drives the delegated
`registerCatalogue` over a real task queue: a task first is the answer and the submit replies with
the call's result, a call first answers as before, an identical repeat joins the running call, a
refused call is reported in `settled[]`, `next_task` names a call still running, and a delegated
create detaches, opens an unattached session, sends its id and attaches the new project (none of it
in the cloud mode). `task-queue.spec.ts` pins the cancellable take, the non-consuming availability,
the expiry order and the withdrawal (queued, handed out, arriving late, a settled one never withdrawn); `session-worker.spec.ts` that a model task is delivered while a slow slot
command runs and a redelivered command runs once; `session-model-tasks.spec.ts` the `modelTasks:
false` refusal (once, `Unavailable`, logged, never queued, questions still delivered) and a task withdrawn
at its deadline counted from its delivery whatever the platform's clock says; `catalogue.spec.ts` the
withdrawn re-read and late submit (refused, nothing sent).
`client-header.spec.ts` pins `x-viable-client` on connector and planning calls and collect hops in
every mode (`sdk` by default, a differently spelled header replaced) and `client()` (404 → `null`).
`profile-seam.spec.ts` pins the seam — hidden and split tools, inherited output schemas, the
structured part on success only, a throwing presenter, the profile's instructions, `describe_platform`
naming no hidden tool, `session_status`'s client line — and that WITHOUT a profile the model is the
identity and no registration carries `outputSchema`; `listing-profile.spec.ts` the listing content
(the destructive, open-world, credit and repeating sets, the text-only tools, descriptions,
instructions, the text rewrite and its notification); `profile-presentation-{work,platform}.spec.ts`
that every presenter's output validates against its schema.
The executor's test commands, port blocks and child environment: `executor-check-jobs.spec.ts`,
`executor-test-stack.spec.ts`, `executor-test-host.spec.ts` (the shared core on fake host ports) and
`check-report.spec.ts` (real `bun test` children and target processes on loopback test ports),
`executor-ports.spec.ts`, `executor-child-env.spec.ts`.

## Depends On

- `@owlmeans/viable-common` — the whole wire contract · `@owlmeans/auth-token` — the carrier guard
- `@owlmeans/client-upload` (`./node` for `fromPaths`), `@owlmeans/upload` — a new project's files
- `@owlmeans/planning` — the protocol tree, the facade contract and its refusals ·
  `@owlmeans/client-planning` — the remote facade and the long-poll commit wait
- `@owlmeans/api`, `@owlmeans/client-context`, `@owlmeans/client-entrypoint`, `@owlmeans/client-config`,
  `@owlmeans/auth-common`, `@owlmeans/entrypoint`, `@owlmeans/route`, `@owlmeans/socket`,
  `@owlmeans/config`, `@owlmeans/context`, `@owlmeans/error`, `@owlmeans/basic-ids`
- `@modelcontextprotocol/sdk` (types only, structurally), `zod`, `fs-extra`, `globby`, `ajv`

## Stack discovery before project creation

`ConnectorApi.account.blueprints()` reads the installed `StackCatalogue` from authenticated
`/connect/account/blueprints`, before a project or session exists. `describe_blueprints` renders and
returns its full structured catalogue: the stacks (`blueprints[]`), their blueprints (`cases[]`), each
blueprint's cases (`categories[]`), tenancy and planning resource capabilities. Both stdio MCP and platform `/mcp` expose
this same SDK tool. The platform bridges to the signed agent registry; never synthesize the deployed
catalogue from frontend presets or a closed-package import.

The remote planning facade hydrates HTTP and collected receipts with empty advisory organization
metadata (`entityId: ''`). Native organization IDs are absent from planning wire replies. Use the
authenticated organization entity slug and the planning scope lifecycle for client isolation;
never resolve permissions or organization identity from a returned planning record.

`describe_blueprints`' released output keeps the registry's older words (`blueprints[]` = stacks, `cases[]` =
blueprints, `categories[]` = cases); its description tells the agent how they map onto the choice arguments
(above: a listed case is passed as `blueprint`, a category as `case`). Server instructions explicitly describe the
stock `owlmeans-fullstack-ts` blueprints: `web`, `scalable`, `ai-pipeline`, `ai-agent`, `game`, `work-management`,
`work-management-tenanted`. Work-management cases include project tracking, CRM, service desk, inventory,
recruiting, field service and process; game cases include casual, online-turn and online-live. The live catalogue
is authoritative for installed custom registries. Read it before proposing a project's blueprint and case.


## Related

- `@owlmeans/viable-mcp-core` and its editions `@owlmeans/viable-mcp` (the npx stdio server),
  `@owlmeans/viable-claude` and `@owlmeans/viable-codex` (the plugins' local servers, on
  `localPluginProfile`) — closed-source; each skill ships in its own package
- [[auth-token]] — the credential and its carrier guard
- [[client-planning]] · [[planning]] — the facade the story tools write through
- `@owlmeans/llm-delegate` (`internal` monorepo, skill `llm-delegate`) — the other end of a model
  task, inside the platform

## Parts

| Part | Load it when |
|---|---|
| [materials](parts/materials.md) | creating a project with files from a connector, reading a project's materials, or a work card's, a request's or a steering message's files (`create_project_with_files`, `list_materials`, `read_material`, `attach_card_files`, `card_materials`, `remove_card_file`, `modify_project_with_files`, `steer_agent_with_files`, `ConnectorApi.materials` / `.batches`) |
| [test-commands](parts/test-commands.md) | running a target's tests or diagnostics through the local executor (`CheckJobStart`/`Status`/`Stop`, `makeCheckJobHelper`) or another host's ports (`./test-host`, `makeCheckJobSupervisor`, `makeTestStackSupervisor`), or giving a local run its own port block (`ports`, `targetPortsHelper.plan`) |
| [test-stack](parts/test-stack.md) | bringing up, reading or taking down a hermetic test stack (`TestStackUp`/`Status`/`Down`, `makeTestStackHelper`, `LocalTestStackUpArgs`) and what the hosting process hands over (`LocalTestOptions`) |
