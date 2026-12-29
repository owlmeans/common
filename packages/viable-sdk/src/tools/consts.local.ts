import { AgentStopScope, ConnectFeedDetail, IamGrantMode, ModerationCategory, WorkcardBatchOutcome, WorkloadKind } from '@owlmeans/viable-common'
import type { MaterialOutcomeStatus } from './materials/types.js'

/** What a production body leaves of a confirmation or consent refusal (`@owlmeans/api` `ApiStatusError`). */
export const BARE_428 = 'api:client:status:428'

/** What a conversion costs, in the words both conversion verbs' descriptions use. */
export const CONVERSION_COST = 'A plan that includes a project conversion covers its AI work up to the'
  + ' conversion limit (1,000,000 credits); beyond it the organization\'s credit limits are spent first,'
  + ' then topped-up credits, and every stage has an estimate. A step that would use the plan\'s'
  + ' conversion or spend credits first answers with what it costs and starts nothing: tell the user,'
  + ' and repeat the call with confirm: true only after they agree. In the delegated mode every model'
  + ' call of a conversion is yours to perform, so it spends no credits and is never asked; in the'
  + ' cloud mode the platform performs all of them.'

/**
 * How much of a drafted field one status answer carries.
 *
 * Generous, because reading the specification IS the confirm step — but bounded, since a tool
 * answer shares one output budget with everything else the host is holding.
 */
export const DRAFT_CAP = 8_000

/** What each moderation category refused, in the words the refusal is explained with. */
export const MODERATION: Record<string, string> = {
  [ModerationCategory.CredentialHarvesting]:
    'collecting other people\'s passwords, one-time codes or card details',
  [ModerationCategory.BrandImpersonation]:
    'passing itself off as an existing brand — by that brand\'s name or its look — or as a real bank;'
    + ' a name and a look of its own fix it, and a product similar to that brand is fine',
  [ModerationCategory.PaymentCapture]:
    'taking payment details on behalf of a merchant the requester does not run',
  [ModerationCategory.AbuseTooling]:
    'abuse — unsolicited bulk messaging, credential stuffing or phishing kits',
}

/** A stack frame, as every runtime prints one. */
export const STACK_FRAME = /^\s+at\s/

/**
 * Wire text a refusal travels as — `package:family:reason`, with any detail after it.
 *
 * What separates an unphrased MARKER from the other things this same field carries: a deadline
 * message, a build warning, a gateway error. Only a marker earns the next-step half, because only
 * a marker is a refusal the parent can neither read nor act on; a build warning is diagnostics
 * somebody asked for and is returned exactly as it stands.
 */
export const MARKER_SHAPE = /^[a-z][\w-]*(?::[\w.-]+)+/

/**
 * Tools the delegated mode's handover leaves alone: the task and question loop itself, and the
 * tools that never reach the platform. Each answers under the ordinary tool deadline.
 */
export const HANDOVER_EXEMPT: ReadonlySet<string> = new Set([
  'next_task', 'submit_task_result', 'next_question', 'answer_question',
  'describe_platform', 'describe_capabilities', 'describe_harness', 'install_harness', 'session_status',
  'local_status', 'run_local', 'stop_local', 'local_setup_guide', 'set_local_service',
])

/** The domain status a parent reads while a tool's call goes on; `project_status` for the rest. */
export const STATUS_TOOL_OF: Readonly<Record<string, string>> = {
  create_story: 'story_status',
  reset_story: 'story_status',
  complete_story: 'story_status',
  update_story: 'story_status',
  delete_story: 'story_status',
  develop_story: 'story_status',
  story_status: 'story_status',
  start_story_batch: 'story_batch_status',
  story_batch_status: 'story_batch_status',
  cancel_story_batch: 'story_batch_status',
  stop_agent: 'project_status',
  steer_agent: 'project_status',
  accept_card_proposals: 'list_cards',
  convert_project: 'conversion_status',
  proceed_conversion: 'conversion_status',
  check_convertible: 'conversion_status',
  purge_origin: 'conversion_status',
  conversion_status: 'conversion_status',
  resume_pipeline: 'pipeline_status',
  pipeline_status: 'pipeline_status',
  git_commit: 'git_status',
  git_discard: 'git_status',
  git_revert: 'git_status',
  publish_to_github: 'git_status',
  github_sync: 'git_status',
  publish_production: 'production_status',
  production_control: 'production_status',
  custom_domain: 'production_status',
  manage_app_user: 'app_users',
  set_app_permission_default: 'app_permissions',
  manage_app_grant: 'app_grants',
  manage_app_organization: 'app_organizations',
  manage_app_group: 'app_groups',
}

/**
 * How often a waiting tool looks again for the session a call may have opened meanwhile — a
 * delegated create opens its unattached session from inside the call it is waiting on.
 */
export const HANDOVER_SLICE_MS = 1_000

// The annotation presets are public (`./consts.js`); re-exported so the catalogue's imports stay as they are.
export { DESTRUCTIVE, IDEMPOTENT_WRITE, READ_ONLY, WRITE } from './consts.js'

/** The edits `proceed_conversion` carries — flat in its input, nested in the call's `update`. */
export const PROCEED_UPDATE_FIELDS = ['name', 'description', 'specification', 'vision', 'designSystem'] as const

/** How a refused capability is named to a person — by the capability parameter a gate asserts. */
export const CAPABILITY_LABELS: Readonly<Record<string, string>> = {
  'feature:connect--local-llm': 'the delegated model mode, where your own agent performs the model calls',
  'feature:branding--whitelabel': 'hiding the OwlMeans credit (white label)',
  'feature:domain--custom': 'custom domains',
  'feature:production--standalone': 'a standalone production sign-in',
}

/** `limit-exhausted:<key>:<used>/<limit>[:<resets at ISO>]` — `LimitExhausted`'s packed body. */
export const LIMIT_EXHAUSTED_FIELDS = /^([^:]+):(\d+)\/(\d+)(?::(.+))?$/

/**
 * How much of one file `read_file` answers with. Generous — a generated source file is far below
 * it — but bounded, since a tool answer shares one output budget with everything else the host holds.
 */
export const FILE_READ_CAP = 100_000

/** What `list_files` lists when no `kind` is named: the generated sources. */
export const SOURCES_KIND = 'sources'

/** What `preview_control` can do to the preview workload, in the words of the web's sandbox card. */
export const PREVIEW_ACTIONS = ['start', 'restart', 'stop', 'rebuild'] as const

/**
 * The tail of the refusal a protected file is written or deleted with
 * (`target-integrity:<path> is part of the project's build configuration and cannot be edited`).
 */
export const PROTECTED_FILE_DETAIL = 'cannot be edited'

/** The configuration and settings scopes a tool may name: the preview's set and production's own. */
export const CONFIG_SCOPES = [WorkloadKind.Ephemeral, WorkloadKind.Production] as const

/** The level `set_inference_mode` sets: the person's own default, or one project's override. */
export const INFERENCE_LEVELS = ['account', 'project'] as const

/** What `set_inference_mode` can set — `inherit` (a project only) unsets the project's override. */
export const INFERENCE_MODES = ['cloud', 'local', 'inherit'] as const

/** Who performs the model calls in each mode, in the words every inference answer uses. */
export const INFERENCE_MODE_WORDS: Readonly<Record<string, string>> = {
  cloud: 'cloud — the platform\'s own models, billed in credits',
  local: 'local — the connected coding agent performs the platform\'s model calls',
}

/**
 * What an inference setting reaches, said by every inference tool: the default of the browser and
 * of connector hosts. A running stdio session retains its resolved mode until restarted.
 */
export const INFERENCE_REACH = 'This is the default the web application and connector hosts use. A'
  + ' stdio connector already running keeps its resolved mode; restart it to reload this preference.'
  + ' An explicit --llm or VIABLE_LLM override takes precedence over the account setting.'

/** The query parameter of the public site's hand-off address that carries the intent reference. */
export const INTENT_REF_PARAM = 'ref'

/** What `github_sync` does: send the project's commits to GitHub, or bring GitHub's into the project. */
export const GIT_SYNC_DIRECTIONS = ['push', 'pull'] as const

/** How many changed paths `git_status` names; the count is always the whole one. */
export const GIT_FILES_SHOWN = 20

/** A GitHub connection's status, in the words every git answer uses. */
export const GITHUB_STATUS_WORDS: Readonly<Record<string, string>> = {
  connected: 'connected, not published yet — publish_to_github creates or picks the repository',
  published: 'published — github_sync pushes and pulls',
  invalid: 'INVALID — GitHub refused the stored access; connect_github again',
}

/** What each push or pull outcome means, and what to do next. */
export const GIT_SYNC_WORDS: Readonly<Record<string, string>> = {
  ok: 'done',
  'up-to-date': 'nothing to do — already in step with GitHub',
  conflict: 'refused: GitHub\'s changes conflict with the project\'s, so the merge was aborted and nothing'
    + ' changed. Resolve it on GitHub (or revert the conflicting commit there), then pull again',
  rejected: 'refused: GitHub has commits the project does not — pull first, then push',
  'no-remote': 'refused: the project is not published to a repository — publish_to_github first',
  'auth-failed': 'refused: GitHub no longer accepts the stored access, so the connection is now invalid —'
    + ' connect_github again, then retry',
}

/** What `production_control` does to the published site: restart it (a stopped one comes back) or stop it. */
export const PRODUCTION_ACTIONS = ['restart', 'stop'] as const

/** What `custom_domain` does: attach a domain, ask the provider about its records again, or detach it. */
export const DOMAIN_ACTIONS = ['attach', 'verify', 'detach'] as const

/** A production workload's status, in the words every production answer uses. */
export const PRODUCTION_STATUS_WORDS: Readonly<Record<string, string>> = {
  'not-deployed': 'not running — never published, or stopped',
  building: 'building — the published site is being built from the current sources',
  deploying: 'deploying — it goes live once its address answers',
  live: 'live',
  error: 'error — the last publish or start failed',
}

/** A custom domain's collapsed status, in the words every domain answer uses. */
export const DOMAIN_STATUS_WORDS: Readonly<Record<string, string>> = {
  none: 'not attached',
  pending: 'registered — waiting for the DNS records',
  pending_validation: 'waiting for the DNS records and the certificate',
  verified: 'verified — the certificate is being issued',
  linked: 'active — the site answers on it',
  error: 'error',
}

/** What `manage_app_user` does to an end user of the generated app. */
export const APP_USER_ACTIONS = ['invite', 'update', 'remove'] as const

/** What `manage_app_grant` does: grant a permission to one subject, or take it back. */
export const APP_GRANT_ACTIONS = ['assign', 'revoke'] as const

/**
 * The grant modes that only take something back — every form (`all`) or the subject's own value
 * (`inherit`) — and so are refused on `manage_app_grant { action: assign }` before any call.
 */
export const REVOKE_ONLY_GRANT_MODES: readonly string[] = [IamGrantMode.All, IamGrantMode.Inherit]

/** What `manage_app_organization` does to an organization of the generated app and its members. */
export const APP_ORGANIZATION_ACTIONS = ['rename', 'add-member', 'update-member', 'remove-member'] as const

/** What `manage_app_group` does to a group of an organization of the generated app. */
export const APP_GROUP_ACTIONS = ['create', 'update', 'delete', 'add-members', 'remove-members'] as const

/** How many rows of one IAM listing a tool prints; the structured answer carries them all. */
export const IAM_ROWS_SHOWN = 50

/** What a grant listing adds under its rows when some are `restricted: true`. */
export const IAM_RESTRICTED_NOTE = '  restricted = inherited (a default, a group or a bundle) but withheld by the subject\'s own'
  + ' restriction — not held; manage_app_grant { action: revoke, mode: inherit } lifts it.'

/** What an `external` IAM listing means — the backend keeps it in a console of its own. */
export const IAM_EXTERNAL = 'This application\'s sign-in is managed in a console of its own (an external'
  + ' identity provider), so the platform lists nothing here — manage it there.'

/** How much of a project's activity `project_activity` reads: what happened, or also the model's words. */
export const FEED_DETAILS = [ConnectFeedDetail.Progress, ConnectFeedDetail.Thinking] as const

/** The longest one feed line is printed — the entry itself keeps its excerpt in the structured content. */
export const FEED_LINE_MAX = 400

/** An organization notice, in words — the same closed vocabulary the browser phrases as its toasts. */
export const FEED_TOAST_WORDS: Readonly<Record<string, string>> = {
  'out-of-tokens': 'a run stopped: the organization ran out of credits — the user tops up in the web application\'s Billing',
  'allowance-exhausted': 'a run stopped: the plan allowance it started on is used up — the user reads their plan in Billing',
  'credits-finishing': 'the organization ran out of credits while a run worked: it finishes, and what it uses past the'
    + ' balance is settled first from the next top-up — no new work starts until then; the user tops up in Billing',
  'credits-stopping': 'the organization ran out of credits while an open-ended change or a conversion stage worked: the'
    + ' step in progress finishes, then it stops; what it used past the balance is settled first from the next top-up',
}

/**
 * The balance gates a connector refusal names (`ConnectOutOfCredits.gate`) that the cards tools phrase
 * on their own — the platform's spec gate (a spec or a feature start) and change gate (an improvement or
 * a task start). Plain strings: the gate vocabulary is the platform's, read off the refusal as it came.
 */
export const SPEC_GATE = 'spec'
export const CHANGE_GATE = 'change'

/** The spec gate's floor in credits — three times a story's: what a spec or a feature start needs in the balance. */
export const SPEC_FLOOR_CREDITS = 100_000

/**
 * The leads of a card the project's own state holds up: `project-repair:broken: <what fails>` — the project does not
 * build, even with everything of the card's run taken back — and two an earlier engine wrote for a design the project's
 * code contradicted, still found on stored cards: `design-repair:blocked: <reasons>` and `design-repair:unresolved:
 * <reasons>`. Read off a failed card's warning (wrapped and capped, so matched anywhere in it): such a card is offered
 * `repair_card`, never `run_card` alone, which fails the same way again.
 */
export const PROJECT_REPAIR_BROKEN_LEAD = 'project-repair:broken:'
export const DESIGN_REPAIR_BLOCKED_LEAD = 'design-repair:blocked:'
export const DESIGN_REPAIR_UNRESOLVED_LEAD = 'design-repair:unresolved:'
export const REPAIR_LEADS: readonly string[] = Object.freeze([PROJECT_REPAIR_BROKEN_LEAD, DESIGN_REPAIR_BLOCKED_LEAD, DESIGN_REPAIR_UNRESOLVED_LEAD])

/** Why a retype was refused (`retype:<why>`), in words. */
export const RETYPE_REFUSALS: Readonly<Record<string, string>> = {
  client: 'This connector does not change card types through this platform (it predates the cards tools). Nothing was changed.',
  status: 'Only a planned, design-failed or failed card can change its type — a designed one holds the design of its'
    + ' type. Nothing was changed; card_status says where it stands.',
  primary: 'The project\'s primary user story stays a user story. Nothing was changed.',
  landing: 'The landing gate story stays a user story. Nothing was changed.',
  members: 'A spec or a feature that holds cards cannot become another type; take its members out first. Nothing was changed.',
  owned: 'The generated code already holds pieces this card owns, so its type is fixed now. Nothing was changed.',
}

/** A running card's batch refusal: nothing of a card changes while it runs. */
const BATCH_LOCKED_RUNNING = 'The card is running, so its files cannot change now — nothing was attached or removed.'
  + ' Attach or remove them once its run has ended.'

/** A request's or a steering message's batch that was already sent: it takes nothing more. */
const BATCH_LOCKED_SENT = 'Those files were already sent with their request or message, so that batch takes nothing'
  + ' more — send the files again with a new call.'

/**
 * Why a batch refused a change (`materials-batch:locked:<status|state>`), in words: a card's files change
 * only while it is planned or failed, a request's or a steering message's only while it is open.
 */
export const BATCH_LOCKED_REFUSALS: Readonly<Record<string, string>> = Object.freeze({
  'in-progress': BATCH_LOCKED_RUNNING,
  'in-design': BATCH_LOCKED_RUNNING,
  running: BATCH_LOCKED_RUNNING,
  member: 'The card sits in a spec or a feature that is running, so its files cannot change now — nothing was'
    + ' attached or removed. Attach or remove them once that run has ended.',
  completed: 'The card is completed, so its files cannot change — nothing was attached or removed. Reset it first'
    + ' (reset_story for a user story; the card\'s Reset in the web application for any other card), then attach'
    + ' them again.',
  sealed: BATCH_LOCKED_SENT,
  analysing: BATCH_LOCKED_SENT,
  ready: BATCH_LOCKED_SENT,
  disposed: BATCH_LOCKED_SENT,
})

/** What `stop_agent` can address: the run in progress, the story in progress, or the whole batch. */
export const STOP_SCOPES = [AgentStopScope.Run, AgentStopScope.Workcard, AgentStopScope.Batch] as const

/** What became of a story of a batch, in the words every batch answer uses. */
export const BATCH_OUTCOME_WORDS: Readonly<Record<string, string>> = {
  [WorkcardBatchOutcome.Completed]: 'completed',
  [WorkcardBatchOutcome.Failed]: 'failed — story_status says why; the batch went on with the next one',
  [WorkcardBatchOutcome.Stopped]: 'stopped by a person — rolled back to where its run started: designed again when it'
    + ' was being developed, design-failed when it was being designed',
  [WorkcardBatchOutcome.Skipped]: 'skipped — it left the project before its turn',
  [WorkcardBatchOutcome.Refused]: 'refused — its start was refused; the batch went on with the next one',
}

/** Why a batch halted when the story it started stopped moving and nothing runs it any more. */
export const BATCH_STALLED_WORDS = 'the story it started stopped moving and nothing runs it any more'
  + ' (the run behind it ended without finishing it)'

/** What every rolled-back story stop says it does: what is lost, and what is kept. */
export const WORKCARD_STOP_ROLLBACK = 'the running story stops at its next step and goes back to where that run started'
  + ' — one being developed returns to designed, every change made since its development started (edits saved in'
  + ' the web editor meanwhile included) rolled back; one being designed ends design-failed ("Stopped by the'
  + ' person"), its earlier design left as it was'

/**
 * How long `create_project_with_files` waits for its files before it answers — inside the tool
 * deadline and the delegated handover's wait. An upload still running then goes on in this process
 * and is sealed when its last file is in; the answer says so and names the status to read.
 */
export const MATERIALS_ANSWER_MS = 35_000

/** Files `create_project_with_files` sends at once. */
export const MATERIALS_UPLOAD_CONCURRENCY = 3

/**
 * Why a file was refused (an upload reason) or taken out (a removal reason), in a few words — the
 * value itself stays in the structured part. A reason this table does not know is shown as it is.
 */
export const MATERIAL_REASON_PHRASES: Readonly<Record<string, string>> = Object.freeze({
  limits: 'over the limits (50 files, 12 MiB each, 50 MiB in all)',
  limit: 'over the limits (50 files, 12 MiB each, 50 MiB in all)',
  'type-mismatch': 'its bytes are not what its name says',
  dangerous: 'active content (scripts or macros) the platform does not keep',
  'refused-kind': 'a program or a compiled binary',
  executable: 'a program or a compiled binary',
  'archive-invalid': 'an archive that cannot be unpacked safely',
  'path-invalid': 'a path that escapes the upload or names a reserved place',
  duplicate: 'a second file at the same path',
  'prompt-injection': 'text that addresses the agent instead of describing the product',
  unreadable: 'it could not be read on this machine',
  empty: 'nothing to send there (an empty folder, or a link — links are never followed)',
})

/**
 * What a project's files are doing, by the platform's upload state — said after the catalogue. A
 * state this table does not know is shown as it is.
 */
export const MATERIALS_STATE_PHRASES: Readonly<Record<string, string>> = Object.freeze({
  uploading: 'files are still arriving; the drafting starts once the upload is sealed',
  sealed: 'the upload is sealed; the platform is about to read the files',
  drafting: 'the platform is reading the files and drafting the project from them — project_status shows the draft',
  drafted: 'the project was drafted from the files — read project_status, then confirm_project builds it',
  placing: 'the files are being placed into the project\'s tree',
  placed: 'the files are in the project\'s tree (docs/materials, and web assets under sources/web/public/assets)',
  purged: 'the files were discarded',
  failed: 'reading the files failed',
})

/** The order `create_project_with_files` counts and lists what became of each file in. */
export const MATERIAL_OUTCOME_ORDER: readonly MaterialOutcomeStatus[] = Object.freeze([
  'accepted', 'rejected', 'refused', 'failed', 'unreadable',
])

/** How each outcome is counted. */
export const MATERIAL_OUTCOME_LABELS: Readonly<Record<MaterialOutcomeStatus, string>> = Object.freeze({
  accepted: 'accepted',
  rejected: 'rejected by the platform',
  refused: 'refused before sending',
  failed: 'failed to send',
  unreadable: 'not readable here',
})

/** The reasons that mean "over the upload's limits" — phrased with a batch's own limits where it has them. */
export const MATERIAL_LIMIT_REASONS: readonly string[] = Object.freeze(['limits', 'limit'])

/** The longest description a `list_materials` line quotes. */
export const MATERIAL_DESCRIPTION_CUT = 200

/**
 * What `create_project` says the platform does with the prompt's references — the one sentence its
 * description (and the listings') carries.
 */
export const REFERENCES_READ = 'Links in the description — web pages, public S3 objects, public Google Drive'
  + ' folders — are fetched and read, a "search online …" request is researched, and the npm packages it names'
  + ' are checked (a suspicious or look-alike package is refused); list_materials shows what was fetched,'
  + ' researched and generated.'

/** What `confirm_project` says about references the confirmed specification adds. */
export const REFERENCES_CONFIRMED = 'Links and "search online" requests the edited specification adds are fetched'
  + ' and researched before the build.'

/** What `confirm_project` says about its `implement` choice — the one sentence its description (and the listings') carries. */
export const IMPLEMENT_CONFIRMED = 'Pass implement: spec to also implement the specification right away once the'
  + ' application is drawn (it costs a spec), or preview to draw the application only.'

/** The `implement` argument of `confirm_project`, described for the model. */
export const IMPLEMENT_INPUT = 'The choice at the specification approval. preview: draw the application only, as'
  + ' without the argument. spec: also implement the specification right away — it costs a spec: the Pro plan\'s'
  + ' free spec of the month, otherwise 100,000 credits; the Free plan needs topped-up credits and is refused'
  + ' without them. Ask the user which they want.'

/** `confirm_project` with `implement` on a platform older than the choice: nothing was confirmed. */
export const IMPLEMENT_UNSUPPORTED = 'This platform does not offer the implement choice yet (it is older than it), so'
  + ' nothing was confirmed. Call confirm_project again without implement: the application is drawn as a preview.'

/** The most references lines of each kind (links, research requests, packages) `list_materials` prints. */
export const REFERENCES_SHOWN = 20

/**
 * A task whose deadline passed before it was answered: the platform withdrew it. Said by
 * `next_task { taskId }` and refused by `submit_task_result` — the id follows the phrase.
 */
export const TASK_WITHDRAWN = 'was withdrawn: the platform stopped waiting for its answer at its deadline (a web'
  + ' search waits ten minutes, a model call forty-five), so nothing was sent. Drop it — do not run or submit it'
  + ' again — and call next_task with no id for the current work.'
