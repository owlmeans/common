import { TRIAGE_CARDS_MAX } from '../work/consts.js'

/**
 * The connector contract — how an external coding agent drives the platform.
 *
 * A "connector session" is one external agent (Claude Code, Codex, Copilot, OpenCode, a CLI, a
 * test) attached to one project. Two axes decide what the platform asks of it:
 *
 * - **target** — where the generated project's tree lives. `Cloud` is a publisher slot and the
 *   platform reaches it as it always has; `Local` is a directory on the user's own machine, and
 *   every file, shell and git command is executed THERE, by the connector, over this contract.
 * - **llm** — who performs the model calls. `Cloud` is the platform's own configured presets,
 *   billed in credits; `Local` hands each call to the parent agent as a MODEL TASK, which it runs
 *   in a clean subagent and submits back.
 *
 * Everything here is serializable and runtime-free: the SDK, the manager API and the agent all
 * read the same declarations, and none of them may reinvent a name the others parse.
 */

/** Where the target project's tree lives for this session. */
export enum ConnectTarget {
  /** A publisher slot: the platform executes commands inside the pod, as it always has. */
  Cloud = 'cloud',
  /** A directory on the user's machine: the connector executes the commands. */
  Local = 'local',
}

/** Who performs the model calls of a run. */
export enum ConnectLlm {
  /** The platform's configured presets — billed against the organization's credits. */
  Cloud = 'cloud',
  /**
   * The parent agent. Each call becomes a `ModelTask` the connector delivers, the parent runs in
   * a clean subagent at low reasoning, and submits back as a `ModelTaskResult`.
   *
   * A paid capability, and an experimental one — see `CONNECT_CAP_LOCAL_LLM_KEY`.
   */
  Local = 'local',
}

/**
 * The parent agents the connector knows how to instruct.
 *
 * It decides ONE thing: the wording of "how to run this task" in a model-task envelope, and the
 * files `install_harness` writes. Anything the platform does differently per harness beyond those
 * two is a bug — the protocol is the same for all of them.
 */
export enum ConnectHarness {
  ClaudeCode = 'claude-code',
  Codex = 'codex',
  Copilot = 'copilot',
  OpenCode = 'opencode',
  Other = 'other',
}

/** What a session is doing. */
export enum ConnectSessionStatus {
  Active = 'active',
  /** The connector said goodbye. */
  Closed = 'closed',
  /** No presence for {@link CONNECT_SESSION_EXPIRE_MS}; nothing said goodbye. */
  Expired = 'expired',
  /** A newer session for the same project took over. */
  Superseded = 'superseded',
}

/** What a connector is able to execute on this session. */
export enum ConnectExecutor {
  Files = 'files',
  Shell = 'shell',
  Git = 'git',
  /**
   * The parent agent PERFORMS the model calls of a run: each one arrives as a `ModelTask`, is run
   * in a clean subagent and submitted back. Advertised exactly when the connector's `llm` is `Local`;
   * a cloud-mode connector never offers it, whatever else it executes.
   */
  Model = 'model',
  /**
   * A PERSON can be asked a question and their answer brought back.
   *
   * Advertised always, and by every connector: a parent agent has a human in front of it by
   * definition, which is the whole reason the platform can ask one anything at all. It is not a
   * narrower `Model` — a model task is inference the platform pays for either way, an inquiry is
   * a decision only a person can make, and a run that cannot ask assumes instead.
   */
  Human = 'human',
  /**
   * The parent agent runs a WEB SEARCH with its own search tool when a model task asks for one
   * ({@link ModelTaskMode.Search}) and answers what it found.
   *
   * Advertised beside `Model` by a connector whose task envelope carries the search rule. It is what
   * the platform goes by: a session that does not advertise it is never handed a search task, and its
   * delegated runs do no online research — so a connector released before search tasks existed keeps
   * the behaviour it had.
   */
  WebSearch = 'web-search',
}

/** What one operation asks a connector to do. */
export enum ConnectOpKind {
  /** Run a slot command against the local tree — the same vocabulary a publisher answers. */
  SlotCommand = 'slot-command',
  /** Run one model call and submit its answer. */
  ModelTask = 'model-task',
  /** Write the target's configuration (its `.env` files) and report what services are reachable. */
  Configure = 'configure',
  /**
   * Put one question to the person the connector is working for, and bring back their answer.
   *
   * An operation like any other — queued to the project, redelivered to whichever session is
   * attached, answered against its own op id — because the alternative was a second channel with
   * its own delivery, expiry and reattachment rules for the one payload that already had them.
   */
  Inquiry = 'inquiry',
}

/** How a connector is receiving operations. */
export enum ConnectTransport {
  Socket = 'socket',
  Pull = 'pull',
}

/** Why an operation failed, in the terms the platform reacts to. */
export enum ConnectOpErrorKind {
  /** The answer did not match the shape asked for; ask again. */
  Malformed = 'malformed',
  /** The connector executed and refused — a path outside the project, a protected file. */
  Refused = 'refused',
  /** The connector cannot serve this at all; the run should stop. */
  Unavailable = 'unavailable',
  /** The connector ran out of time. */
  Timeout = 'timeout',
}

/** What shape a model task's answer came back in. */
export enum ModelTaskResultKind {
  Text = 'text',
  Json = 'json',
  ToolCalls = 'tool-calls',
  Error = 'error',
}

/**
 * The power classes a parent agent offers, and the platform asks for.
 *
 * Three, because a parent has at most a few models and the platform has twenty roles. The
 * mapping is data ({@link MODEL_TIER_ROLES}) rather than a per-role negotiation: a parent says
 * which of its models is strong, standard and cheap, and the platform stamps each role's tier onto
 * the task it hands out. A parent offering fewer tiers gets its best available one — never a
 * silent downgrade to nothing.
 */
export enum ModelTier {
  Strong = 'strong',
  Standard = 'standard',
  Cheap = 'cheap',
}

/**
 * Role → tier.
 *
 * Keyed by the values of `ModelRole`. The platform stamps the tier onto the task, so a client needs no table of its own. A role
 * absent from it gets {@link ModelTier.Standard}.
 */
export const MODEL_TIER_ROLES: Record<string, ModelTier> = {
  'senior-ba': ModelTier.Strong,
  'senior-developer': ModelTier.Strong,
  'senior-ui-developer': ModelTier.Strong,
  'senior-designer': ModelTier.Strong,
  'dev-orchestrator': ModelTier.Strong,
  'data-architect': ModelTier.Strong,
  'api-architect': ModelTier.Strong,
  'view-architect': ModelTier.Strong,
  'middle-ba': ModelTier.Standard,
  'middle-designer': ModelTier.Standard,
  'product-manager': ModelTier.Standard,
  'utility': ModelTier.Cheap,
  'picker': ModelTier.Cheap,
  'security-expert': ModelTier.Strong,
  'junior-security-expert': ModelTier.Standard,
  'researcher': ModelTier.Standard,
  'slice-coder': ModelTier.Strong,
  'test-author': ModelTier.Strong,
  'e2e-author': ModelTier.Strong,
  'explorer': ModelTier.Strong,
  'flow-architect': ModelTier.Strong,
  'restorer': ModelTier.Strong,
  'judge': ModelTier.Strong,
}

/** What the model task asks the parent's subagent to produce. */
export enum ModelTaskMode {
  /** Prose or code. */
  Text = 'text',
  /** Exactly one JSON object matching `outputSchema`. */
  Json = 'json',
  /** A JSON array of tool calls chosen from `tools`. */
  Tools = 'tools',
  /**
   * A web search the subagent runs with ITS OWN search tool — the one mode in which it is asked to use
   * a tool. The query and its limits are the conversation; the answer is ONE JSON object matching
   * `outputSchema` (`{ text, sources, queries? }`, or `{ unavailable: true }` from a subagent without a
   * web search), submitted as a `json` result. Handed only to a session advertising
   * {@link ConnectExecutor.WebSearch}.
   */
  Search = 'search',
}

/** Who a message in a model task's conversation came from. */
export enum ModelTaskRole {
  System = 'system',
  User = 'user',
  Assistant = 'assistant',
  Tool = 'tool',
}

/** Why a domain operation cannot currently advance. */
export enum ConnectWaitReason {
  Person = 'person',
  ModelTask = 'model-task',
  LocalConnector = 'local-connector',
  Environment = 'environment',
}

/**
 * Where a project's structure step stands, as `connect.project.structure.*` answers it — the
 * platform's preliminary record statuses, value for value (the connect module owns its own
 * vocabulary): `pending → analysing → awaiting ⇄ advising | uploading → specifying → specified`, or
 * `failed`. A project past its initialization reads `specified`. The view types it as a plain string,
 * because it crosses a version skew and a newer platform may answer with a status this one never heard of.
 */
export enum ConnectStructureStatus {
  Pending = 'pending',
  Analysing = 'analysing',
  /** Waiting for the person: the structure may be edited (`connect.project.structure.submit`). */
  Awaiting = 'awaiting',
  Uploading = 'uploading',
  /** An advice round runs over the person's edits and ideas. */
  Advising = 'advising',
  /** The decision is settled; the specification is being written. */
  Specifying = 'specifying',
  Specified = 'specified',
  Failed = 'failed',
}

/** Where a project's structure step belongs: a new project's creation, or an existing application's conversion. */
export enum ConnectStructureOrigin {
  Creation = 'creation',
  Conversion = 'conversion',
}

/** The longest ideas text one structure submission adds — the platform's own ceiling. */
export const CONNECT_STRUCTURE_IDEAS_MAX = 4_000

/**
 * The shapes a question can take on the wire.
 *
 * Mirrors `InquiryKind` in `@owlmeans/llm-common` value for value, and is deliberately a SEPARATE
 * name rather than an import: the connect module is the wire contract and owns its own vocabulary
 * — the same reason `ModelTask` mirrors `DelegatedTask` — which also keeps `manager-api`, which
 * does not depend on the model runtime, free of `@owlmeans/llm-common`. Values are byte-identical,
 * so the platform's mapper is a widening rather than a translation table, and a test pins that.
 */
export enum ConnectInquiryKind {
  /** Pick one of the offered options, or several when `multiple` is set. */
  Choice = 'choice',
  /** Free text. */
  Text = 'text',
  /** Yes or no. */
  Confirm = 'confirm',
}

/**
 * How long the platform waits for a person to answer one question.
 *
 * The same forty-five minutes a model task gets, and for the same reason: the bound exists so a
 * parent that has gone away eventually fails the step rather than holding a project lock forever,
 * not to pace somebody who is thinking.
 */
export const CONNECT_INQUIRY_TIMEOUT_MS = 2_700_000

/** Options one choice question may offer. Beyond this it is a text question with a hint. */
export const CONNECT_INQUIRY_MAX_OPTIONS = 12

/**
 * The ceiling on an answer's text.
 *
 * ONE ceiling for the whole stack: the twin is `DEFAULT_INQUIRY_ANSWER_CHARS` in
 * `@owlmeans/llm-common`, and the two must stay equal. Two ceilings means the layer with the
 * larger one truncates silently at the smaller, and the caller records an assumption about an
 * answer the person actually gave.
 */
export const CONNECT_INQUIRY_MAX_TEXT = 2_000

/**
 * How long a session survives without a sign of life.
 *
 * A connector refreshes its presence on every long poll and every submit. Ten minutes is generous
 * on purpose: a parent agent running one model task in a subagent can be silent for several, and
 * expiring a session under it would fail a run that was progressing.
 */
export const CONNECT_SESSION_EXPIRE_MS = 600_000

/** Presence key lifetime. Refreshed far more often than it expires. */
export const CONNECT_PRESENCE_TTL_MS = 90_000

/**
 * The longest a `pull` may hold its response open.
 *
 * Under the ~100 s an edge proxy allows an idle response, and under every MCP host's per-tool
 * ceiling — Codex's default is 60 s. A poll that answers empty is not a failure; it is how a
 * connector with nothing to do stays cheap.
 */
export const CONNECT_PULL_MAX_WAIT_MS = 45_000

/** Ops in flight for one project before a dispatcher waits for room. */
export const CONNECT_MAX_PENDING = 32

/**
 * How long the platform waits for a parent agent to answer one model task.
 *
 * Forty-five minutes: a subagent on a large refactor, a rate-limited provider, a human who walked
 * away mid-turn. The bound exists so a dead parent eventually fails the step rather than holding a
 * project lock forever — not to pace a working one.
 */
export const CONNECT_MODEL_TASK_TIMEOUT_MS = 2_700_000

/** How long the platform waits for a connector to write the target's configuration. */
export const CONNECT_CONFIGURE_TIMEOUT_MS = 60_000

/**
 * The header a DELEGATED connector names a write with — a UUID it generated, sent on every non-GET
 * request and reused when that request is retried.
 *
 * In the delegated mode a write may wait on a model call the connector's own parent performs, which
 * can take longer than an edge proxy holds a response open (~100 s). So the platform answers such a
 * call early with {@link ConnectCallPending} (HTTP 202) once it has held it for
 * {@link CONNECT_CALL_ACCEPT_MS}, and the connector collects the outcome by this id through
 * `connect.call.collect` — request now, collect later.
 */
export const CONNECT_CALL_HEADER = 'x-viable-call'

/** How long the platform holds a named call before it answers `{ pending }` instead of the result. */
export const CONNECT_CALL_ACCEPT_MS = 20_000

/** How long ONE collect long poll holds before answering `pending`, in seconds (also its maximum `wait`). */
export const CONNECT_CALL_COLLECT_WAIT_SEC = 25

/**
 * A pending call whose heartbeat is older than this is LOST: the process that held it stopped
 * before it recorded an outcome, and a collect answers {@link ConnectCallState.Lost}.
 */
export const CONNECT_CALL_LOST_MS = 90_000

/** Where a named call stands, as a collect reports it. */
export enum ConnectCallState {
  /** Still running on the platform — collect again. */
  Pending = 'pending',
  /** Finished: the result carries the call's value, or its marshalled error. */
  Settled = 'settled',
  /** Its outcome was never recorded — whether it took effect is read from its domain status. */
  Lost = 'lost',
}

/**
 * Which connector edition is calling — read from {@link CONNECT_CLIENT_HEADER} on every request.
 *
 * A request WITHOUT the header is {@link ConnectClientKind.Legacy}: a published connector or SDK
 * user from before the header existed, and it behaves exactly as it always did. A value this version
 * does not know is {@link ConnectClientKind.Other} (the raw value kept for the log) and is treated
 * like any connector that may infer — an unknown name fails open, never closed.
 */
export enum ConnectClientKind {
  /** No header: a published connector (≤ 0.1.19-rc.0) or an older SDK user. Platform-side only. */
  Legacy = 'legacy',
  /** A `@owlmeans/viable-mcp` build that names itself. */
  Mcp = 'viable-mcp',
  /** The Claude Code plugin's stdio package. */
  Claude = 'viable-claude',
  /** The Codex plugin's stdio package. */
  Codex = 'viable-codex',
  /** The SDK used directly without naming itself — what `makeSdkContext` sends by default. */
  Sdk = 'sdk',
  /** The platform's own `POST /mcp` (unchanged). */
  Hosted = 'hosted',
  /** The Claude listing endpoint, `POST /mcp/claude`. */
  HostedClaude = 'hosted-claude',
  /** The OpenAI listing endpoint, `POST /mcp/openai`. */
  HostedOpenai = 'hosted-openai',
  /** A header value this version does not know. */
  Other = 'other',
}

/** The header a connector names its edition with: `<kind>` or `<kind>/<version>`. */
export const CONNECT_CLIENT_HEADER = 'x-viable-client'

/** The longest version a client header may carry; a longer one is dropped, never cut. */
export const CONNECT_CLIENT_VERSION_MAX = 64

/** The longest raw header value kept for an {@link ConnectClientKind.Other} client (for the log). */
export const CONNECT_CLIENT_RAW_MAX = 128

/**
 * Kinds that may NEVER act as the platform's inference: no delegated session, no `Model` executor,
 * no model-task operations, no `local` preference writes. `hosted` is NOT here — `/mcp` stays as it
 * is (its stateless host never delegates anyway).
 */
export const CONNECT_CLIENT_NO_INFERENCE: readonly ConnectClientKind[] = Object.freeze([
  ConnectClientKind.Claude, ConnectClientKind.Codex, ConnectClientKind.HostedClaude, ConnectClientKind.HostedOpenai,
])

/**
 * The capability key that gates the local-LLM mode.
 *
 * The scoped parameter a route passes to `entitled(...)` is composed by the platform, which owns
 * the payment vocabulary — this is only the key a capability set stores.
 */
export const CONNECT_CAP_LOCAL_LLM_KEY = 'connect--local-llm'

/**
 * The ceilings of a project's branding strings on the connector wire.
 *
 * Each equals its twin in the platform's own branding contract (`BRANDING_COPYRIGHT_MAX`,
 * `BRANDING_ORGANIZATION_MAX`, `BRANDING_URL_MAX`) and must stay equal: a connector refused below the
 * web form's limit, or accepted above it and refused further in, is one value with two answers.
 * The Google tag's is its own — the longest id any Google product issues is well under it.
 */
export const CONNECT_BRANDING_COPYRIGHT_MAX = 200
export const CONNECT_BRANDING_ORGANIZATION_MAX = 120
export const CONNECT_BRANDING_URL_MAX = 2048
export const CONNECT_BRANDING_GOOGLE_TAG_MAX = 32

/**
 * The bounds of one configuration variable on the connector wire: an environment variable's NAME
 * (a letter or underscore, then letters, digits and underscores), its value, and how many one save
 * may carry per side.
 */
export const CONNECT_CONFIG_NAME_PATTERN = '^[A-Za-z_][A-Za-z0-9_]*$'
export const CONNECT_CONFIG_NAME_MAX = 128
export const CONNECT_CONFIG_VALUE_MAX = 32_768
export const CONNECT_CONFIG_SAVE_MAX = 100

/**
 * The longest file path a connector may address in a cloud target — the web editor's own bound
 * (`ProjectFileQuerySchema`), so one path never has two answers.
 */
export const CONNECT_FILE_PATH_MAX = 512

/**
 * Which change of one file a FILE OPERATION is — a write started on `connect.files.write` (the web
 * editor's `manager.back.files.write`) or a delete started on `connect.files.removal`
 * (`manager.back.files.removal`). Both answer at once and are read back by their operation id.
 */
export enum FileOperationKind {
  /** The whole content of one file written (created or replaced). */
  Write = 'write',
  /** One file deleted. */
  Delete = 'delete',
}

/**
 * Where one file operation stands (`ConnectFileOperation.state`). `queued`, `writing` and `building`
 * are RUNNING: read again. `saved`, `failed` and `lost` are VERDICTS: settled once, never rewritten.
 * `expired` answers an operation the platform keeps no record of (gone, never started, or another
 * project's) — never an HTTP 404.
 */
export enum FileWriteState {
  /** Accepted, the agent has not started it. */
  Queued = 'queued',
  /** The protected-path refusal, the content check (a write only) and the change of the file are running. */
  Writing = 'writing',
  /** The file is WRITTEN (or deleted); the preview rebuild runs. */
  Building = 'building',
  /** Done and the rebuild finished — `build` says how it ended; a failed rebuild never fails the change. */
  Saved = 'saved',
  /** NOT changed: `error` holds the typed refusal, marshalled (`content-refused:<category>`, …), or `''`. */
  Failed = 'failed',
  /**
   * The outcome was never recorded — the agent stopped while it worked. `written` tells whether the
   * file had been changed before it stopped; read the file to see what it holds.
   */
  Lost = 'lost',
  /** No record of this operation is kept (any more) — read the file to see what it holds. */
  Expired = 'expired',
}

/** How the preview rebuild after a file operation ended. A failed one never fails the operation. */
export enum FileWriteBuild {
  Built = 'built',
  Failed = 'failed',
}

/** The longest an operation id may be — base58 as the platform mints it, a path segment and a store key. */
export const CONNECT_FILE_OPERATION_MAX = 64

/**
 * The longest ONE operation read (`connect.files.operation?wait=`) holds for the operation to leave
 * the state it is in, in seconds — under every MCP host's tool ceiling.
 */
export const CONNECT_FILE_OPERATION_WAIT_SEC = 20

/**
 * The most characters of one app's `cause` a connector is shown (`ConnectAppView.cause`) — the head
 * of a build or start error; the whole of it is the preview's own report.
 */
export const CONNECT_APP_CAUSE_MAX = 2_000

/**
 * The most characters of one material's text a read answers (`connect.project.materials.read`) —
 * the connector's `read_file` cap, so a material and a generated file are cut at the same length.
 */
export const CONNECT_MATERIAL_TEXT_MAX = 100_000

/** Where a material's text came from (`ConnectMaterialText.source`). */
export enum ConnectMaterialTextSource {
  /** The markdown analogue the analysis wrote of a document (`docs/materials/transcripts/…`). */
  Transcript = 'transcript',
  /** The file's own bytes, decoded as UTF-8 — a textual file (markdown, code, CSV, SVG, a diagram). */
  Text = 'text',
  /**
   * A document the platform generated from the project's references and lists in its materials index
   * (`ConnectMaterialCatalogue.generated`: a research report, a reference summary, a package skill).
   */
  Generated = 'generated',
}

/**
 * The bounds of a marketing-consent withdrawal: how many consent keys one call may name, and how
 * long one key may be. Which keys exist is the platform's catalogue, checked by the handler — an
 * unknown key refuses the whole call rather than being silently dropped.
 */
export const CONNECT_PRIVACY_KEYS_MAX = 32
export const CONNECT_PRIVACY_KEY_MAX = 128

/**
 * The bounds of the git and GitHub routes — each the web's own (`@owlmeans/git`'s commit and revert
 * arguments, the platform's publish, picker and link schemas), so one value never has two answers:
 * a commit message, a commit hash (abbreviated or full), an owner or repository name, a branch name,
 * a picker page and a picker search.
 */
export const CONNECT_GIT_MESSAGE_MAX = 200
export const CONNECT_GIT_HASH_PATTERN = '^[0-9a-f]{7,40}$'
export const CONNECT_GITHUB_NAME_MAX = 100
export const CONNECT_GITHUB_BRANCH_MAX = 200
export const CONNECT_GITHUB_PAGE_MAX = 1000
export const CONNECT_GITHUB_SEARCH_MAX = 200

/**
 * The bounds of the production routes: a custom domain is a DNS host name (the web's own domain
 * rule — labels of letters, digits and inner hyphens, a letter-led top label), and the standalone
 * redirect addresses are a bounded list of bounded strings.
 */
export const CONNECT_DOMAIN_MIN = 4
export const CONNECT_DOMAIN_MAX = 253
export const CONNECT_DOMAIN_PATTERN = '^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\\.)+[a-zA-Z][a-zA-Z0-9-]{0,62}$'
export const CONNECT_REDIRECTS_MAX = 32
export const CONNECT_REDIRECT_URI_MAX = 2048

/** The longest access-token id a connector may name — the token routes' own bound. */
export const CONNECT_TOKEN_ID_MAX = 128

/**
 * What a connector reads instead of the browser's sockets: three bounded feeds the platform keeps per
 * project (its agent activity), per organization (its notices) and per preview (its file changes).
 * A read names the last entry it saw (`after`, a cursor the previous read answered) and may hold for
 * at most {@link CONNECT_FEED_WAIT_MAX_SEC} seconds for the next entry — cursor polling, never a socket.
 */
export enum ConnectFeedKind {
  /** A model call or a platform step started. */
  RunStart = 'run-start',
  /** A model call or a platform step finished. */
  RunStop = 'run-stop',
  /** A line the platform wrote for a reader — a boot gate, a refusal, the scaffold stage. */
  Message = 'message',
  /** An excerpt of what a model is writing: tokens coalesced per run, never one entry per token. */
  Thinking = 'thinking',
  /** A pipeline crossed a step boundary. */
  Step = 'step',
  /** A planning card (the project or a story) changed. */
  Card = 'card',
  /** A workload's status or warnings changed. */
  Slot = 'slot',
  /** A conversion moved: a stage started, finished, failed or waits on a decision. */
  Conversion = 'conversion',
  /** An open-ended change left uncommitted files: commit or discard them. */
  GitProposal = 'git-proposal',
  /** One tool call of a model run came back — its name and outcome, never its content. */
  ToolResult = 'tool-result',
  /** The project's agent lock was taken or released. */
  Lock = 'lock',
  /** An organization notice (the balance ran out, a plan allowance was used up). */
  Toast = 'toast',
  /** A file of the preview's tree was added, changed or removed. */
  File = 'file',
}

/** How much of a project's activity a read answers. */
export enum ConnectFeedDetail {
  /** Every entry but the model's own words — what happened, step by step. */
  Progress = 'progress',
  /** Everything, the coalesced model output included. */
  Thinking = 'thinking',
}

/** The longest a feed read holds for the next entry, in seconds — under every MCP host's tool ceiling. */
export const CONNECT_FEED_WAIT_MAX_SEC = 20

/** The most entries one feed read answers, and how many it answers when the caller names none. */
export const CONNECT_FEED_LIMIT_MAX = 200
export const CONNECT_FEED_LIMIT_DEFAULT = 50

/**
 * A feed cursor: a Redis stream id (`<ms>-<seq>`). `CONNECT_FEED_START` is the cursor of a feed that
 * had nothing yet — reading after it answers everything that arrives.
 */
export const CONNECT_FEED_CURSOR_PATTERN = '^[0-9]{1,20}-[0-9]{1,20}$'
export const CONNECT_FEED_CURSOR_MAX = 41
export const CONNECT_FEED_START = '0-0'

/** The access-token prefix the platform issues. Every connector token starts with it. */
export const CONNECT_TOKEN_PREFIX = 'vib_'

/**
 * The production platform's own `/mcp` endpoint — what a person configures a URL-based MCP host
 * with (`claude mcp add --transport http viable <this>`), and what a verification tool points at
 * when nothing overrides it. The npx server never calls it (it talks to the REST API); it is a
 * property of the PLATFORM, so it lives beside the other values both ends must agree on.
 *
 * `CONNECT_ENV_MCP_URL` overrides it, and so does a same-named key in `~/.owlmeans`; the
 * environment wins over the file (`@owlmeans/cli-auth`'s `loadOwlmeansEnv`, which the resolver
 * that reads them lives beside). A deployment's own `/mcp` resource identifier is NOT this value —
 * it is built from that deployment's own API host.
 */
export const CONNECT_DEFAULT_API_URL = 'https://api.owlmeans.com'
export const CONNECT_DEFAULT_MCP_URL = `${CONNECT_DEFAULT_API_URL}/mcp`
export const CONNECT_ENV_MCP_URL = 'VIABLE_MCP_URL'

/**
 * The marker a local project keeps so a connector attaching later knows which platform project it
 * is. No secrets: an id, a slug and the API it belongs to.
 */
export const CONNECT_MARKER_FILE = '.viable/connect.json'
/** Where a local run records its child processes. Never committed. */
export const CONNECT_RUN_FILE = '.viable/run.json'
/** Where a local target keeps the keypair its backend signs internal calls with. Never committed. */
export const CONNECT_LOCAL_SECRETS_FILE = '.viable/local.json'
/** The directory all three live in; a re-initialization must keep it. */
export const CONNECT_MARKER_DIR = '.viable'

/**
 * The block a connector owns inside a target's `.env`.
 *
 * Everything between the markers is rewritten on every configure push; everything outside is the
 * user's and is never touched. A local target's database URL is the user's line — the platform
 * provisions no database on a developer's machine.
 */
export const CONNECT_ENV_BEGIN = '# --- viable:managed ---'
export const CONNECT_ENV_END = '# --- /viable:managed ---'

/** Redis resource aliases the platform registers for the relay. */
export const CONNECT_OP_PUBSUB = 'connect-op-pubsub'
export const CONNECT_RESULT_PUBSUB = 'connect-result-pubsub'
export const CONNECT_OP_STORE = 'connect-op-store'
export const CONNECT_RESULT_STORE = 'connect-result-store'
export const CONNECT_SESSION_PUBSUB = 'connect-session-pubsub'

/** The backend resource alias for session records. */
export const RES_CONNECT_SESSION = 'connect-session'

/**
 * The connector's route ids.
 *
 * Owned here rather than by the platform because they ARE the contract: the SDK, the MCP host and
 * the manager API all address the same aliases, and a client that had to be handed its own copy of
 * the tree would be a second place for a name to drift. The platform spreads the declarations
 * these produce into its own entrypoint list and binds handlers onto them.
 *
 * Story mutations use the planning CARD surface. The connector story status route composes that
 * card with its pipeline run and pending inquiry without creating a second mutation path.
 */
export const connect = Object.freeze({
  base: 'viable:manager-api:connect:base',
  /**
   * The organization's own records — branding defaults, inference preferences, access tokens,
   * privacy choices. A ROOT of its own (`/connect/account`), never a child of `base`: it carries the
   * deployment's ACCOUNT gate, and a child would resolve both ownership gates under one gate service
   * (`getGates()` keeps one gate per service), so one of them would silently not apply.
   */
  account: Object.freeze({
    base: 'viable:manager-api:connect:account:base',
    blueprints: 'viable:manager-api:connect:account:blueprints',
    /**
     * The organization's branding defaults — its name and copyright line, copied into every new
     * project — read, saved, and backfilled into the projects whose rows are still blank.
     */
    branding: Object.freeze({
      get: 'viable:manager-api:connect:account:branding:get',
      save: 'viable:manager-api:connect:account:branding:save',
      backfill: 'viable:manager-api:connect:account:branding:backfill',
    }),
    /**
     * The person's own inference preference — who performs the model calls (`ConnectLlm`) for every
     * project they have not decided about individually. Reading is free; `set` carries the
     * deployment's `ConnectPaidGate.LocalLlm` gate, exactly its browser twin's. It is the default of
     * the URL-configured host and the browser's connector card — never a running stdio connector's
     * own `--llm`, which stays what that process was started with.
     */
    llm: Object.freeze({
      get: 'viable:manager-api:connect:account:llm:get',
      set: 'viable:manager-api:connect:account:llm:set',
    }),
    /**
     * The person's own access tokens: listed, and one revoked. There is NO create: minting is the
     * one act that turns a stolen credential into a permanent one, and stays the browser's.
     */
    tokens: Object.freeze({
      list: 'viable:manager-api:connect:account:tokens:list',
      revoke: 'viable:manager-api:connect:account:tokens:revoke',
    }),
    /**
     * The person's own marketing consents: read, and withdrawn. There is NO grant and no terms
     * acceptance — a consent is a person's express act in the browser; a withdrawal is never harder
     * than a grant (GDPR Art. 7(3)), so it is the one write a connector may make.
     */
    privacy: Object.freeze({
      status: 'viable:manager-api:connect:account:privacy:status',
      withdraw: 'viable:manager-api:connect:account:privacy:withdraw',
    }),
    /**
     * The intent-first hand-off's pickup for a signed-in caller: the prompt a visitor stashed on the
     * public site, collected ONCE by its reference — the same record and throttle as the guest pickup.
     */
    intent: Object.freeze({
      pickup: 'viable:manager-api:connect:account:intent:pickup',
    }),
    /**
     * Every end user of every app the organization owns — the owner console's read-only aggregate
     * (`back.iam.users.list`). A person is managed per project, under `connect.iam`.
     */
    iam: Object.freeze({
      users: 'viable:manager-api:connect:account:iam:users',
    }),
    /**
     * The organization's notices — what the browser shows as toasts (the balance ran out, a plan
     * allowance was used up) — read by cursor (`?after=&wait=`): the browser's notifications socket,
     * polled. Under the account gate, its twin's organization-wide reach.
     */
    notifications: 'viable:manager-api:connect:account:notifications',
  }),
  session: Object.freeze({
    open: 'viable:manager-api:connect:session:open',
    openDelegated: 'viable:manager-api:connect:session:open-delegated',
    close: 'viable:manager-api:connect:session:close',
  }),
  op: Object.freeze({
    pull: 'viable:manager-api:connect:op:pull',
    submit: 'viable:manager-api:connect:op:submit',
  }),
  project: Object.freeze({
    create: 'viable:manager-api:connect:project:create',
    /**
     * Create a project that waits for its files: the create body plus the announcement of what the
     * connector is about to upload (`materials: { files, bytes }`). The same answer as `create`; the
     * drafting starts once the upload below is sealed. A route of its own — the create body is closed.
     */
    createWithMaterials: 'viable:manager-api:connect:project:create-with-materials',
    /**
     * Create a project from a sentence whose references the platform reads: `create`'s own body and
     * answer, but the platform scans the prompt for links (pages, public S3 objects, public Google
     * Drive folders) and online research requests and fetches, researches and screens them before the
     * drafting. A route of its own — the released `create` stays exactly as it was.
     */
    createWithReferences: 'viable:manager-api:connect:project:create-with-references',
    /**
     * Confirm a drafted project and initialize it with its references refreshed: `confirm`'s own body
     * and answer, but the links and research requests the confirmed specification adds are fetched and
     * researched before the files are placed. A route of its own — the released `confirm` is unchanged.
     */
    confirmWithReferences: 'viable:manager-api:connect:project:confirm-with-references',
    /**
     * Confirm a drafted project with the CHOICE at the specification approval (`implement`): the
     * preview only, or the init's spec implemented right away once the application is drawn — the spec
     * gate asked at the confirm (create, then spec). `confirmWithReferences`' body and answer otherwise
     * (the references are refreshed). A route of its own — the released `confirm` is unchanged.
     */
    confirmImplementation: 'viable:manager-api:connect:project:confirm-implementation',
    /**
     * Create a project with the person's CHOICE made before the specification — the blueprint, the
     * case and its category, a bot's platforms, the tenancy flags (each absent is Auto) — and, with
     * `reviewStructure`, stopping at the structure step for the person (where the environment allows
     * it). `createWithReferences`' reading of the prompt, and its files when it announces them as
     * `createWithMaterials` does; the same answer. A route of its own — the released create stays as
     * it was and never stops.
     */
    createWithChoice: 'viable:manager-api:connect:project:create-with-choice',
    /**
     * A project's STRUCTURE — the blueprint, the case and the parts (common, shared, library, pair,
     * api, web, worker) with their areas, purposes and edges: read (the preliminary record while the
     * creation or the conversion is at its structure step, the project card's after), and submitted
     * from the structure step — an edit that asks for advice is an advice round billed as part of
     * the initialization (`confirm: true` asked first); one without advice continues. `accept` is the
     * person's own decision: the blueprint and case they chose and their agreement to the structure
     * (`agreed: true`) — the one way a record that requires the agreement goes on to the specification.
     */
    structure: Object.freeze({
      get: 'viable:manager-api:connect:project:structure:get',
      submit: 'viable:manager-api:connect:project:structure:submit',
      accept: 'viable:manager-api:connect:project:structure:accept',
    }),
    /**
     * A NEW project's files ("materials"): the upload tree whose session IS the project (`state`, the
     * streamed `file`, `remove`, `seal` — no `open`: the creation opens the session, and no `abort`:
     * a connector seals with what arrived), the
     * drafting asked again (`draft { force? }`), and the two reads every host has — the catalogue and
     * one material's text. The aliases below `base` are `makeUploadProtocols`' own (`<base>:<member>`).
     */
    materials: Object.freeze({
      base: 'viable:manager-api:connect:project:materials',
      state: 'viable:manager-api:connect:project:materials:state',
      file: 'viable:manager-api:connect:project:materials:file',
      remove: 'viable:manager-api:connect:project:materials:remove',
      seal: 'viable:manager-api:connect:project:materials:seal',
      draft: 'viable:manager-api:connect:project:materials:draft',
      catalogue: 'viable:manager-api:connect:project:materials:catalogue',
      read: 'viable:manager-api:connect:project:materials:read',
    }),
    /**
     * The files of a work card, a free-flight request or a steering message — a BATCH, analysed only
     * when its owner starts: `open` creates (or, for a card, re-opens) one; the upload tree whose
     * session IS the batch (`state`, the streamed `file`, `remove`, `seal` — no `open`, no `abort`:
     * `open` above opens it, and a connector seals with what arrived); `view` reads it. The aliases of
     * the four upload members are `makeUploadProtocols`' own (`<base>:<member>`).
     */
    batches: Object.freeze({
      base: 'viable:manager-api:connect:project:batches',
      open: 'viable:manager-api:connect:project:batches:open',
      state: 'viable:manager-api:connect:project:batches:state',
      file: 'viable:manager-api:connect:project:batches:file',
      remove: 'viable:manager-api:connect:project:batches:remove',
      seal: 'viable:manager-api:connect:project:batches:seal',
      view: 'viable:manager-api:connect:project:batches:view',
    }),
    /**
     * A person's request triaged first (`request`'s answer) with the files of a request batch beside
     * the prompt — analysed when the run starts. A route of its own: `request`'s body is closed.
     */
    requestWithMaterials: 'viable:manager-api:connect:project:request-with-materials',
    /**
     * A steering message with the files of a steer batch — amended and screened when the running
     * change reads it. A route of its own: `steer`'s body is closed.
     */
    steerWithMaterials: 'viable:manager-api:connect:project:steer-with-materials',
    confirm: 'viable:manager-api:connect:project:confirm',
    list: 'viable:manager-api:connect:project:list',
    status: 'viable:manager-api:connect:project:status',
    attach: 'viable:manager-api:connect:project:attach',
    reinit: 'viable:manager-api:connect:project:reinit',
    modify: 'viable:manager-api:connect:project:modify',
    /**
     * A person's request in words, TRIAGED first: a question is answered by reading, a small fix is
     * made by the agent at once (free flight), anything bigger is filed as cards of the right type on
     * the person's own channel — and started on request once the agent lets go of the project. What a
     * cards client sends `modify_project` to; the legacy `modify` keeps its exact behaviour.
     */
    request: 'viable:manager-api:connect:project:request',
    /**
     * Cards PROPOSED by a request read beside a running card run (an advisory request: read-only, it files
     * nothing): `list` the open proposals, `accept` all or some of a proposal's cards — created as the
     * person's own, never started — or `dismiss` it. Proposals are filed only on the person's decision.
     */
    proposals: Object.freeze({
      list: 'viable:manager-api:connect:project:proposals:list',
      accept: 'viable:manager-api:connect:project:proposals:accept',
      dismiss: 'viable:manager-api:connect:project:proposals:dismiss',
    }),
    /**
     * Rename a project — its name, brief and what its code says it is called; never its address.
     * A new name is an agent run paid like free flight.
     */
    rename: 'viable:manager-api:connect:project:rename',
    /**
     * Delete the project and everything it owns — its workloads, stories, documents and connector
     * sessions. Irreversible; the tool asks for an explicit `confirm`.
     */
    destroy: 'viable:manager-api:connect:project:destroy',
    /**
     * Stop what the agent runs — the web's Stop: a story run stops at its next step and is rolled
     * back to its start, an open-ended change stops once the model's current answer arrives and
     * ends with a short summary; with the `batch` scope the batch is cancelled first.
     */
    stop: 'viable:manager-api:connect:project:stop',
    /** Send the running open-ended change a message; it is read before the agent's next model call. */
    steer: 'viable:manager-api:connect:project:steer',
    /**
     * A story BATCH — the web's Run all: several planned stories implemented one after another, in
     * the order the platform chooses. Started, read (the project's latest batch, or none) and
     * cancelled — no further story starts — and the story it started is stopped and rolled back.
     */
    batch: Object.freeze({
      start: 'viable:manager-api:connect:project:batch:start',
      get: 'viable:manager-api:connect:project:batch:get',
      cancel: 'viable:manager-api:connect:project:batch:cancel',
    }),
    /**
     * What the project's agent is doing, read by cursor (`?after=&limit=&wait=&detail=`): run starts
     * and stops, pipeline steps, card, workload and conversion changes, git proposals, tool outcomes
     * and — with `detail=thinking` — the model's own words, coalesced. The browser's project socket,
     * polled.
     */
    activity: 'viable:manager-api:connect:project:activity',
    /**
     * The project's inference override — `null` inherits the person's preference — and what it
     * resolves to. `set` carries `ConnectPaidGate.LocalLlm`, exactly its browser twin's (clearing an
     * override is a write as well).
     */
    llm: Object.freeze({
      get: 'viable:manager-api:connect:project:llm:get',
      set: 'viable:manager-api:connect:project:llm:set',
    }),
    /**
     * Planning kits — ready sets of card types and status flows the platform writes into a
     * target's common package (`describe` lists them, `apply` writes one and rebuilds the slot).
     */
    kit: Object.freeze({
      describe: 'viable:manager-api:connect:project:kit:describe',
      apply: 'viable:manager-api:connect:project:kit:apply',
    }),
    /**
     * The project's applications — the app map (`main` alone for a project without an apps record)
     * and, for a cloud preview, each app's interface build and server. A local project answers the
     * map alone: its processes are its owner's.
     */
    apps: 'viable:manager-api:connect:project:apps',
    /**
     * The project's own branding — copyright, organization, the two legal links, the Google tag.
     * The platform credit is deliberately NOT here: hiding it is a paid capability with its own
     * gated route, and a connector setting the rest must never be able to touch it.
     */
    branding: Object.freeze({
      get: 'viable:manager-api:connect:project:branding:get',
      save: 'viable:manager-api:connect:project:branding:save',
      /**
       * Hide or show the platform credit — white label, a PAID capability: the route carries the
       * deployment's `ConnectPaidGate.Whitelabel` gate, exactly its browser twin's.
       */
      credit: 'viable:manager-api:connect:project:branding:credit',
      /** Replace the project's organization name and copyright with the organization's defaults. */
      copyDefaults: 'viable:manager-api:connect:project:branding:copy-defaults',
    }),
  }),
  /**
   * The project's configuration variables — what the generated application reads from its
   * environment, backend and frontend. A backend VALUE never crosses the connector: it is a secret,
   * and a tool result is written into whatever transcript the parent keeps. A frontend value is
   * baked into the public bundle, so it is returned.
   */
  config: Object.freeze({
    get: 'viable:manager-api:connect:config:get',
    save: 'viable:manager-api:connect:config:save',
    recollect: 'viable:manager-api:connect:config:recollect',
  }),
  story: Object.freeze({
    status: 'viable:manager-api:connect:story:status',
  }),
  /**
   * Work cards of every type — the cards wire. The cards themselves are planning cards reached
   * through the planning tree; these are what planning cannot answer alone: one card's composed status
   * (its members, plan, proposals, a task's inputs and its run), Run together (a new spec of the
   * selected cards, started on request), and Run all as a proposal first (`plan`, nothing written) and
   * the accepted assignment applied (`runAll`, one batch); `rerun` starts a container for exactly its
   * failed or unfinished members (the person's Start, the container's gate); `repair` fixes the project's
   * code a card's design was blocked by (a design-repair contradiction) in a free-flight run, then starts
   * the card's last assignment again (the web's Repair project); `developOnly` is the person's Start without the
   * browser tests (the web's Develop only: `fields.e2e: false`); `flow` reads where a card's runs stand, step by step.
   */
  cards: Object.freeze({
    status: 'viable:manager-api:connect:cards:status',
    together: 'viable:manager-api:connect:cards:together',
    plan: 'viable:manager-api:connect:cards:plan',
    runAll: 'viable:manager-api:connect:cards:run-all',
    rerun: 'viable:manager-api:connect:cards:rerun',
    repair: 'viable:manager-api:connect:cards:repair',
    developOnly: 'viable:manager-api:connect:cards:develop-only',
    flow: 'viable:manager-api:connect:cards:flow',
    /**
     * A card's batch: read (`get` — the batch or `null`) and one of its files' text (`read`, the
     * materials read's answer). Its files are uploaded through `project.batches`.
     */
    materials: Object.freeze({
      get: 'viable:manager-api:connect:cards:materials:get',
      read: 'viable:manager-api:connect:cards:materials:read',
    }),
    /** Whether the card's text is read for links, "search online" requests and packages at its Start. */
    references: 'viable:manager-api:connect:cards:references',
  }),
  /**
   * What the project knows about itself — its entities with their attributes, screens, layouts and tests: listed, read,
   * written whole against the `seq` that was read, removed. The web's Knowledge screen under the same rules (a run that
   * holds the project, a record in use, the content gate).
   */
  records: Object.freeze({
    list: 'viable:manager-api:connect:records:list',
    get: 'viable:manager-api:connect:records:get',
    save: 'viable:manager-api:connect:records:save',
    remove: 'viable:manager-api:connect:records:remove',
  }),
  convert: Object.freeze({
    create: 'viable:manager-api:connect:convert:create',
    /**
     * `create` with the person's blueprint, case and its category, a bot's platforms and the tenancy
     * flags (each absent is Auto), settled at import and recorded on the card as the person's. A route
     * of its own — the released create's body is closed.
     */
    createWithChoice: 'viable:manager-api:connect:convert:create-with-choice',
    check: 'viable:manager-api:connect:convert:check',
    start: 'viable:manager-api:connect:convert:start',
    proceed: 'viable:manager-api:connect:convert:proceed',
    status: 'viable:manager-api:connect:convert:status',
    purge: 'viable:manager-api:connect:convert:purge',
  }),
  inquiry: Object.freeze({
    answer: 'viable:manager-api:connect:inquiry:answer',
  }),
  /**
   * A cloud target's generated tree: list it, read, write and delete one file, and list the
   * project's metadata documents (stories, specifications, everything under `docs/` and `.agents/`).
   * A write and a delete rebuild the preview, exactly as the web editor's do.
   */
  files: Object.freeze({
    list: 'viable:manager-api:connect:files:list',
    get: 'viable:manager-api:connect:files:get',
    save: 'viable:manager-api:connect:files:save',
    remove: 'viable:manager-api:connect:files:remove',
    meta: 'viable:manager-api:connect:files:meta',
    /**
     * The preview tree's file changes, read by cursor (`?after=&wait=`) — the web editor's watch
     * socket, polled. A read starts the preview's watcher when it is not running yet.
     */
    changes: 'viable:manager-api:connect:files:changes',
    /**
     * A write STARTED (`save`'s body): answers at once with the operation (`queued`) the agent then
     * writes, checks and rebuilds; read it back on `operation`. Nothing holds the request open.
     */
    write: 'viable:manager-api:connect:files:write',
    /** A delete STARTED (`remove`'s input, as a body): answers at once with the operation (`queued`). */
    removal: 'viable:manager-api:connect:files:removal',
    /**
     * One file operation's state by its id (`?wait=` holds the read until it changes, at most
     * `CONNECT_FILE_OPERATION_WAIT_SEC`): running, a verdict, or `expired` — never a 404.
     */
    operation: 'viable:manager-api:connect:files:operation',
  }),
  /**
   * The project's PREVIEW workload — the web's sandbox controls: start it, restart it, stop it,
   * rebuild it from a clean dependency install. A cloud target only, and never the production one.
   */
  sandbox: Object.freeze({
    run: 'viable:manager-api:connect:sandbox:run',
    restart: 'viable:manager-api:connect:sandbox:restart',
    stop: 'viable:manager-api:connect:sandbox:stop',
    rebuild: 'viable:manager-api:connect:sandbox:rebuild',
    /**
     * Restart ONE application of the preview — its server, and with `web` its interface build —
     * while its siblings and the worker keep serving. Answers the apps as they then stand.
     */
    restartApp: 'viable:manager-api:connect:sandbox:restart-app',
  }),
  /**
   * The project's APP STRUCTURE changed by the person — an app added (with the areas it takes over,
   * or a new home area), an area of the project's own added to an app, an area moved to another app.
   * Each runs the free-flight app tools' checks and applies as its own short run under the project
   * lock (the platform update first, the rebuild last); a held call is collected (`x-viable-call`).
   * Each answers the apps as they then stand, with what changed.
   */
  apps: Object.freeze({
    add: 'viable:manager-api:connect:apps:add',
    addArea: 'viable:manager-api:connect:apps:add-area',
    bindArea: 'viable:manager-api:connect:apps:bind-area',
  }),
  /** The organization's workloads, every project and kind, as the connector's small projection. */
  slot: Object.freeze({
    list: 'viable:manager-api:connect:slot:list',
  }),
  /**
   * How the platform sees the caller — the edition its `x-viable-client` header names, which door it
   * came through and whether it may act as the platform's inference. A route of its own, because an
   * existing answer never grows a field an older connector might refuse.
   */
  client: Object.freeze({
    identify: 'viable:manager-api:connect:client:identify',
  }),
  /**
   * A cloud target's git repository — the web Git dialog's own calls: the status (with the project's
   * GitHub connection), the history, a commit, a discard and an append-only revert.
   */
  git: Object.freeze({
    status: 'viable:manager-api:connect:git:status',
    log: 'viable:manager-api:connect:git:log',
    commit: 'viable:manager-api:connect:git:commit',
    discard: 'viable:manager-api:connect:git:discard',
    revert: 'viable:manager-api:connect:git:revert',
  }),
  /**
   * The project's GitHub connection: begin authorizing it (`authorize` answers the address the PERSON
   * opens — the authorization is completed by the platform's web application when GitHub returns
   * there, and no connector route completes it), publish, push, pull, disconnect, and the import
   * picker's repositories, branches and origin link. The GitHub token never crosses any of them.
   */
  github: Object.freeze({
    authorize: 'viable:manager-api:connect:github:authorize',
    publish: 'viable:manager-api:connect:github:publish',
    push: 'viable:manager-api:connect:github:push',
    pull: 'viable:manager-api:connect:github:pull',
    disconnect: 'viable:manager-api:connect:github:disconnect',
    repos: 'viable:manager-api:connect:github:repos',
    branches: 'viable:manager-api:connect:github:branches',
    link: 'viable:manager-api:connect:github:link',
  }),
  /**
   * A cloud target's PRODUCTION workload — the web Publish dialog's own calls: its status (the
   * workload and its domain), publish, restart and stop; a custom domain attached, verified and
   * detached; and the standalone sign-in configuration (read — never its client secret — and its
   * redirect addresses replaced). Never the preview: that is `sandbox`.
   */
  production: Object.freeze({
    status: 'viable:manager-api:connect:production:status',
    publish: 'viable:manager-api:connect:production:publish',
    restart: 'viable:manager-api:connect:production:restart',
    stop: 'viable:manager-api:connect:production:stop',
    domain: Object.freeze({
      attach: 'viable:manager-api:connect:production:domain:attach',
      verify: 'viable:manager-api:connect:production:domain:verify',
      detach: 'viable:manager-api:connect:production:domain:detach',
    }),
    auth: Object.freeze({
      get: 'viable:manager-api:connect:production:auth:get',
      redirects: 'viable:manager-api:connect:production:auth:redirects',
    }),
  }),
  /**
   * The project's generated app's sign-in (its IAM) — the owner console's own calls, per app: its end
   * users (listed, invited, updated, removed), its permission definitions and their defaults, the
   * grants of a person or a group, the organizations it has members in (retitled, members managed)
   * and their groups. `scope` picks the preview's client (default) or production's. Platform records,
   * so a local target's app is managed here too. The staff synchronization has no twin.
   */
  iam: Object.freeze({
    permissions: 'viable:manager-api:connect:iam:permissions',
    defaultUpdate: 'viable:manager-api:connect:iam:default-update',
    grants: Object.freeze({
      list: 'viable:manager-api:connect:iam:grants:list',
      assign: 'viable:manager-api:connect:iam:grants:assign',
      revoke: 'viable:manager-api:connect:iam:grants:revoke',
    }),
    users: Object.freeze({
      list: 'viable:manager-api:connect:iam:users:list',
      invite: 'viable:manager-api:connect:iam:users:invite',
      update: 'viable:manager-api:connect:iam:users:update',
      remove: 'viable:manager-api:connect:iam:users:remove',
    }),
    organizations: Object.freeze({
      list: 'viable:manager-api:connect:iam:organizations:list',
      update: 'viable:manager-api:connect:iam:organizations:update',
      members: 'viable:manager-api:connect:iam:organizations:members',
      addMember: 'viable:manager-api:connect:iam:organizations:add-member',
      updateMember: 'viable:manager-api:connect:iam:organizations:update-member',
      removeMember: 'viable:manager-api:connect:iam:organizations:remove-member',
    }),
    groups: Object.freeze({
      list: 'viable:manager-api:connect:iam:groups:list',
      ensure: 'viable:manager-api:connect:iam:groups:ensure',
      update: 'viable:manager-api:connect:iam:groups:update',
      remove: 'viable:manager-api:connect:iam:groups:remove',
      members: 'viable:manager-api:connect:iam:groups:members',
      addMembers: 'viable:manager-api:connect:iam:groups:add-members',
      removeMembers: 'viable:manager-api:connect:iam:groups:remove-members',
    }),
  }),
  pipeline: Object.freeze({
    state: 'viable:manager-api:connect:pipeline:state',
    resume: 'viable:manager-api:connect:pipeline:resume',
  }),
  /**
   * A delegated write answered early (`{ pending }`) is collected here by its `x-viable-call` id —
   * the transport's route, not a `ConnectorApi` member.
   */
  call: Object.freeze({
    collect: 'viable:manager-api:connect:call:collect',
  }),
})

/**
 * The paid gates a deployment may inject into the connector tree (`ConnectEntrypointOptions.paid`).
 *
 * The KIND of payment gate a connector route carries is part of the contract — which route spends
 * which capability or limit — while its gate alias and parameters belong to the deployment, which
 * owns the payment vocabulary. Every connector twin of a gated browser route carries exactly that
 * route's gate, so a capability is never cheaper through the connector than in the browser.
 */
export enum ConnectPaidGate {
  /** The delegated (local) model mode. */
  LocalLlm = 'local-llm',
  /** Hiding the platform credit — white label. */
  Whitelabel = 'whitelabel',
  /** Attaching a custom domain to a production workload. */
  CustomDomain = 'custom-domain',
  /** A standalone production sign-in configuration. */
  ProductionStandalone = 'production-standalone',
  /** Publishing holds a published-sites unit — a LIMIT gate, not a capability. */
  PublishedSites = 'published-sites',
}

/** Tier → the model the parent will run it on. Free-form; display only. */
export const ModelTierValues = Object.values(ModelTier)

/**
 * The most cards one Run together selection names through the connector — the platform's spec cap
 * (`SPEC_CARDS_MAX`): the combined pass's prompt and settle bound grow with every member.
 */
export const CONNECT_CARDS_TOGETHER_MAX = 24

/** The longest idempotency key a Run together request names. */
export const CONNECT_CARDS_KEY_MAX = 128

/**
 * The most cards one proposal holds — what a request read beside a running card proposes: one triage answer's cards
 * ({@link TRIAGE_CARDS_MAX}, the platform's `AGENT_CONSOLE_PROPOSALS_MAX`); an accept names its items by index below it.
 */
export const CONNECT_PROPOSAL_ITEMS_MAX = TRIAGE_CARDS_MAX

/** The most open proposals one `connect.project.proposals.list` answers, newest first. */
export const CONNECT_PROPOSALS_LIST_MAX = 20

/**
 * Where a proposal stands: `open` (the person may accept all or some of its cards, or dismiss it), `accepted` (its
 * cards were created — accepting again answers the same cards) or `dismissed` (nothing was created).
 */
export const CONNECT_PROPOSAL_STATES = Object.freeze(['open', 'accepted', 'dismissed'] as const)
