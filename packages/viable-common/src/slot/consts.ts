/**
 * The slot command vocabulary — what one process asks another to do to a target project's tree.
 *
 * It lives here, beside the target-shape manifest and the metadata layout, because THREE
 * independent executors answer it and none of them owns it: the publisher inside an ephemeral or
 * production pod, the agent's remote helper that speaks to that publisher, and the connector SDK
 * that executes the same commands on a developer's own machine. A vocabulary owned by one of them
 * is a vocabulary the other two copy, and a copied enum drifts silently — the last time a role
 * vocabulary was duplicated, one copy answered `common` for every role the other had added and
 * type checks ran against the wrong package with nothing failing.
 */

/**
 * Which workload a slot record describes.
 *
 * `Ephemeral` is the live-preview pod (publisher + one-shot builds + SSE reload), `Production`
 * the hardened pod that serves real end users from prebuilt artifacts, and `Local` a target
 * project that lives on a developer's own machine and has no pod at all — its file, shell and git
 * commands are executed by the connector on that machine, and nothing about it is provisioned,
 * routed, reconciled or published.
 */
import { TargetLayout } from '../integrity/consts.js'

export enum WorkloadKind {
  Ephemeral = 'ephemeral',
  Production = 'production',
  /**
   * The target project is on the user's disk, reached through a connector session.
   *
   * A slot record still exists — it is what carries the project's slug, its OIDC client and its
   * configuration — but it owns no namespace, no volume, no hostname and no certificate. Every
   * cloud-only operation (run/stop/restart the sandbox, publish, push to a remote, watch files)
   * refuses for it rather than half-working.
   */
  Local = 'local',
}

export enum SlotCommandType {
  Files = 'files',
  Shell = 'shell',
  Git = 'git',
  Database = 'database',
}

/**
 * The database commands of a slot.
 *
 * `Info` and `Query` inspect the live dev database; a target's schema and data repairs belong in its
 * source migrations. `Change`, `Dump` and `Restore` are the one narrow exception — the data change a
 * person asked a task for: DML only, one statement, one transaction, a row cap, a statement timeout,
 * the app role, on the preview database only, and always behind a `Dump` the agent takes first.
 *
 * `Repair`, `Reset`, `QueueRead` and `QueueClear` are how an agent puts a development workload's own stores right when the
 * application no longer starts on them: the test copies' schemas ({@link TEST_SCHEMA_PREFIX}) freely, the preview's own
 * data (`app`) behind a copy of its tables. Only an ephemeral publisher answers any of them, so production is out of reach.
 */
export enum SlotDatabaseCommand {
  Info = 'databaseInfo',
  Query = 'databaseQuery',
  /** One DML statement in one transaction, under an idempotency key ({@link DATABASE_CHANGE_LIMITS}). */
  Change = 'databaseChange',
  /** A data dump of the app schema with its schema fingerprint ({@link DATABASE_BACKUP_LIMITS}). */
  Dump = 'databaseDump',
  /** Put a dump back: refused unless the schema fingerprint still matches; the backend is stopped meanwhile. */
  Restore = 'databaseRestore',
  /** Schema and data statements of an agent repairing one schema, in one transaction ({@link DATABASE_REPAIR_LIMITS}). */
  Repair = 'databaseRepair',
  /** Drop one schema with everything in it and leave it empty: the application creates its tables again at its next start. */
  Reset = 'databaseReset',
  /** The keys of the queue store, or what one of them holds ({@link QUEUE_STORE_LIMITS}). */
  QueueRead = 'queueRead',
  /** Delete keys of the queue store, the application's own namespace alone. */
  QueueClear = 'queueClear',
}

/** The schema the preview's own data is in. */
export const DATABASE_APP_SCHEMA = 'app'

/** What the schema of a test copy is named by: `test_<level>`, never the preview's data. */
export const TEST_SCHEMA_PREFIX = 'test_'

/** Where the `app` tables stand as they were before an agent began to change them — one copy, made again once the application ran in between. */
export const DATABASE_KEPT_SCHEMA = 'viable_before_repair'

/** The bounds of one agent repair: its statements, what a statement may take, and how long it waits for a lock. */
export const DATABASE_REPAIR_LIMITS = {
  maxStatements: 40,
  maxStatementChars: 16_000,
  timeoutMs: 120_000,
  lockTimeoutMs: 10_000,
} as const

/** Which part of the queue store: the preview's own jobs, or the ones of its test copies. */
export enum QueueStoreScope {
  App = 'app',
  Test = 'test',
}

/** The bounds of one look into the queue store, and of what one clearing walks through. */
export const QUEUE_STORE_LIMITS = {
  maxKeys: 200,
  maxPatternChars: 200,
  maxValueBytes: 32_768,
  maxEntries: 50,
} as const

export const DATABASE_READ_LIMITS = {
  defaultRows: 100,
  maxRows: 1000,
  maxBytes: 131_072,
  maxQueryChars: 16_000,
  maxParams: 100,
  timeoutMs: 10_000,
} as const

/**
 * The bounds of one task data change (`SlotDatabaseCommand.Change`): statement length, parameter
 * count, the default and highest row cap, the statement timeout, and the idempotency key's length.
 */
export const DATABASE_CHANGE_LIMITS = {
  maxStatementChars: 16_000,
  maxParams: 100,
  maxRows: 1_000,
  timeoutMs: 15_000,
  maxKeyChars: 200,
} as const

/**
 * The bounds of one app-schema backup: a dump's size on the wire (its tables as JSON, escapes
 * included — so a restore's request body stays under the publisher's body limit), and the statement
 * timeouts of a dump and of a restore's one transaction.
 */
export const DATABASE_BACKUP_LIMITS = {
  maxBytes: 16 * 1024 * 1024,
  dumpTimeoutMs: 60_000,
  restoreTimeoutMs: 120_000,
} as const

export enum SlotGitCommand {
  Ensure = 'ensure',
  /**
   * Bring a remote repository's tree onto a volume that already exists.
   *
   * NOT `git clone`: a slot's directory is never empty — provisioning leaves its own metadata
   * there — and `git clone` refuses a non-empty destination. The executor therefore initializes,
   * adds the remote, fetches at a bounded depth and checks the branch out over the tree.
   */
  Clone = 'clone',
  Status = 'status',
  /**
   * Which files differ between a commit (`since`, HEAD when absent) and the working tree, each
   * with the blob oid of its working-tree content (`null` for a deleted file). Read-only: tracked
   * changes, staged or not, plus untracked files that are not ignored. `files` is `null` when the
   * base commit cannot be resolved — the caller then treats everything as possibly changed.
   */
  Changes = 'changes',
  Commit = 'commit',
  Log = 'log',
  Discard = 'discard',
  RevertTo = 'revertTo',
  SetRemote = 'setRemote',
  Push = 'push',
  Pull = 'pull',
  /**
   * Keep the working tree as it stands on a branch BESIDE the one it is on: `{ branch, message }` →
   * `{ commit, created }`. HEAD, the index and the files stay as they are; the branch is never pushed. An executor
   * that predates it refuses the command — a caller then goes on without it.
   */
  Checkpoint = 'checkpoint',
  /** What such a branch holds that HEAD does not: `{ branch }` → `{ tip, commits }`. */
  Checkpoints = 'checkpoints',
  /** The working tree put to what a commit holds, HEAD unmoved: `{ hash }` → the git status. What stood is not kept. */
  RestoreTo = 'restoreTo',
  /**
   * A kept branch's work brought into a clean working tree over what HEAD became since, never committed, HEAD winning
   * every conflict: `{ branch, hash? }` → `{ joined, conflicts }`; `hash` — a commit the branch holds, else its latest.
   */
  Rejoin = 'rejoin',
  /** Remove a kept branch: `{ branch }` → `{ dropped }`. One the platform did not make is left alone. */
  DropBranch = 'dropBranch',
}

export enum SlotFileCommand {
  EmptyProject = 'emptyProject',
  DeleteProject = 'deleteProject',
  InitializeProject = 'initializeProject',
  GetSourceList = 'getSourceList',
  GetStructuredList = 'getStructuredList',
  ReadFile = 'readFile',
  ReadSource = 'readSource',
  ReadPossibleSource = 'readPossibleSource',
  ReadSources = 'readSources',
  WriteFile = 'writeFile',
  /**
   * Write bytes: `{ filePath, base64 }` → `{}`. Strict base64 of at most
   * {@link SLOT_BINARY_MAX_BASE64_CHARS}, written beside and renamed over, confined to the tree.
   */
  WriteBinaryFile = 'writeBinaryFile',
  /**
   * Read bytes: `{ filePath }` → `{ base64, size }`. Confined to the tree (a symlink resolving out
   * of it is refused), a regular file only, at most {@link SLOT_BINARY_MAX_BYTES} — the write's own
   * ceiling, so whatever was placed can be read back. What a multi-modal read of a placed material
   * and file-streams' `WorkloadReader` stand on.
   */
  ReadBinaryFile = 'readBinaryFile',
  WriteSource = 'writeSource',
  DeleteFile = 'deleteFile',
  FindFilesWithEnvVars = 'findFilesWithEnvVars',
  GetRootPath = 'getRootPath',
  /**
   * List a tree with a size and a binary flag per entry, bounded by a caller-given limit.
   *
   * The reason it exists rather than being composed out of {@link SlotFileCommand.GetSourceList}
   * plus a read per file: a foreign repository can hold a hundred thousand files, and one round
   * trip each — over a signed HTTP call to a pod, or over a connector on somebody's laptop — is
   * not a slower version of the same thing, it is a walk that never finishes.
   */
  StatTree = 'statTree',
  /**
   * Read the first N bytes of one file.
   *
   * A census classifies a file from its head; reading whole files to do it would hold a 1 MB
   * export in memory to look at its first line. The answer is text, so a binary head comes back
   * as whatever decoding produced — which is exactly the signal the entropy classification wants.
   */
  ReadHead = 'readHead',
  /**
   * Move everything in the project root into a subdirectory, keeping a named few in place.
   *
   * One command rather than a listing plus a move per file, because it must be ATOMIC from the
   * caller's point of view: a relocation interrupted half way leaves a tree that is neither the
   * origin nor a target, and nothing downstream can tell which files already moved. Binary-safe —
   * it moves paths and never reads contents.
   */
  Relocate = 'relocate',
  /** Delete a directory and everything under it. The purge of a relocated origin. */
  RemoveTree = 'removeTree',
}

export enum SlotShellCommand {
  Bun = 'bun',
  /**
   * Re-resolve every dependency from scratch, then install.
   *
   * NOT `bun install` — that reproduces the lockfile, which is the whole problem. A target's
   * `@owlmeans/*` ranges are carets, but its lockfile was written once at project init and pins
   * the versions that were current that day; a republished framework fix therefore never reaches
   * a slot that already exists, however many times it is rebuilt. Truncating the lockfile first
   * is what project initialization does, so a reinstalled slot converges on the dependency state
   * a freshly created one would have.
   *
   * It is deliberately NOT part of {@link SlotShellCommand.Build}: that runs after every agent
   * file write and has to stay seconds long. This is minutes, and only a user asking for it.
   */
  Reinstall = 'reinstall',
  BuildCommon = 'buildCommon',
  Validate = 'validate',
  ValidateWithRenderer = 'validateWithRenderer',
  Build = 'build',
  /**
   * Reconcile the target's database with its code.
   *
   * The target owns its own structure: every `@owlmeans/postgres` resource creates and updates its
   * table while the OwlMeans context initializes. So a sync is not a command run against the source
   * tree — it is *bootstrap the role/database if needed, then restart the backend* and report
   * whatever DDL or migration error the boot produced. There is nothing to generate and no
   * migration file to apply.
   */
  DbSync = 'dbSync',
  /** Rollup-build the backend only — the type check the frontend renderer build cannot give it. */
  ValidateBackend = 'validateBackend',
  /**
   * Boot the target backend for real, in isolation, and report why it failed.
   *
   * A foreign key that names a resource nothing registers, a service alias nobody provides, a
   * context that wedges on init — none of it is visible to `tsc`, and all of it kills the app at
   * startup. The check runs a SECOND backend process on its own port against a scratch schema,
   * reads the target's own health verdict and kills it again, so the serving backend and the
   * live preview are untouched.
   *
   * The command STARTS the check and returns immediately (`{ result: null, started: true }`);
   * the verdict is read with {@link SlotShellCommand.BootCheckStatus}. A boot is minutes of
   * build + startup, and holding one HTTP request open for it made a slot fault indistinguishable
   * from a hung agent for the whole of the caller's timeout. A second start while one runs joins
   * the running check rather than spawning another instance onto the port.
   */
  BootCheck = 'bootCheck',
  /**
   * Report the boot check started by {@link SlotShellCommand.BootCheck}:
   * `{ running, startedAt, report }`. `report` is the last completed verdict, so a poll that
   * arrives after completion still gets the answer.
   */
  BootCheckStatus = 'bootCheckStatus',
  /**
   * Report whether the sandbox still holds the generated application.
   *
   * Structural, cheap and model-free: a handful of file reads checked against
   * `TARGET_INTEGRITY_FILES`. It exists as a command because the publisher is the only process
   * with the volume in front of it, and the agent needs the same answer before it lets a git
   * merge reach a build. The publisher enforces the manifest on its own before every spawn
   * regardless — this command is how a caller asks first rather than finding out from a
   * failed build.
   */
  Integrity = 'integrity',
  /**
   * Restart one app's api process: `{ app }` → `{ result }` (error text or `null`).
   *
   * The app's own supervisor drops its process and starts it again; siblings, the worker and the
   * web servers are untouched. Only a publisher listing {@link SlotRuntimeCapability.RestartApp}
   * answers it — an older one says `Unknown command`.
   */
  RestartApp = 'restartApp',
  /**
   * What this runtime can do: `{ result: null, capabilities, apps, parts? }` — the capability list
   * ({@link SLOT_RUNTIME_CAPABILITIES}), the apps it serves and, for a structure with runnable parts
   * beyond its pairs, those parts. Reads only; an older publisher says `Unknown command`, which reads
   * as "no capabilities".
   */
  RuntimeInfo = 'runtimeInfo',
  /**
   * Restart one worker process: `{ part }` → `{ result }` (error text or `null`). Absent `part`, or
   * `worker`, is the stock worker; another name is a structure's extra worker. Its siblings, the apis
   * and the web servers are untouched. Only a publisher listing {@link SlotRuntimeCapability.Structure}
   * answers it — an older one says `Unknown command`.
   */
  RestartWorker = 'restartWorker',
  /**
   * Start a check job — a test level (`unit`, `integration`, `e2e`) or the diagnostics script
   * (`CheckJobKind`): `CheckJobStartArgs` → `CheckJobAnswer` (`started: true`). The executor composes
   * the `bun test` command itself from the job kind, so a tampered `test:*` script never runs. Answered
   * only by a runtime listing {@link SlotRuntimeCapability.Tests} (diagnostics:
   * {@link SlotRuntimeCapability.Diagnostics}); refused in production mode; an older one says
   * `Unknown command`.
   */
  CheckJobStart = 'checkJobStart',
  /** Report a check job: `CheckJobRef` → `CheckJobAnswer` (`running`, and the summary once it ended). */
  CheckJobStatus = 'checkJobStatus',
  /** Stop a check job and its process group: `CheckJobRef` → `CheckJobAnswer`. */
  CheckJobStop = 'checkJobStop',
  /**
   * Start the hermetic test stack — every app's api and worker on the run's test ports, a scratch
   * schema, its own key prefix, the fake model or the relay: `TestStackUpArgs` → `TestStackAnswer`
   * (`started: true`). Never routed publicly; refused in production mode.
   */
  TestStackUp = 'testStackUp',
  /** Report the test stack: `TestStackRef` → `TestStackAnswer` (its apps' URLs once `ready`). */
  TestStackStatus = 'testStackStatus',
  /** Stop the test stack and every process it started: `TestStackRef` → `TestStackAnswer`. */
  TestStackDown = 'testStackDown',
  /**
   * Open a browser session against a running test stack: `BrowserOpenArgs` → `BrowserAnswer` (its
   * `session`). At most `BROWSER_SESSION_LIMITS.sessions` at once. Answered only by a runtime listing
   * {@link SlotRuntimeCapability.Browser}; refused in production mode.
   */
  BrowserOpen = 'browserOpen',
  /** One action of an open session: `BrowserActArgs` → `BrowserAnswer`. */
  BrowserAct = 'browserAct',
  /** Close a browser session: `BrowserSessionRef` → `BrowserAnswer`. */
  BrowserClose = 'browserClose',
}

/** What a slot runtime can do beyond the commands every publisher answers. */
export enum SlotRuntimeCapability {
  /** It serves the apps of the topology record, each under its mount, and scopes commands by `app`. */
  Apps = 'apps',
  /** It answers {@link SlotShellCommand.RestartApp}. */
  RestartApp = 'restart-app',
  /**
   * It runs every part of the topology record's structure: libraries built in record order, an api or
   * a web of their own under its mount, extra workers — and answers {@link SlotShellCommand.RestartWorker}.
   * A tree whose record names a part beyond its pairs is served only by a runtime listing it.
   */
  Structure = 'structure',
  /**
   * It serves a structure's static home SITE at the host's root — `main` under its recorded mount,
   * `/__reload` and `/robots.txt` answered by the root (the site's) server, a missing `/assets/*`
   * answered from main's build. A tree whose record holds a site is served only by a runtime listing it.
   */
  Site = 'site',
  /**
   * It answers the check-job commands for the test levels and the test stack
   * ({@link SlotShellCommand.CheckJobStart} … {@link SlotShellCommand.TestStackDown}). A test-enabled
   * dev runtime only: never a production one, and absent from {@link SLOT_RUNTIME_CAPABILITIES} until
   * a runtime of this version implements it.
   */
  Tests = 'tests',
  /** It answers the browser commands ({@link SlotShellCommand.BrowserOpen} … {@link SlotShellCommand.BrowserClose}). */
  Browser = 'browser',
  /** It runs the target's diagnostics script as a check job (`CheckJobKind.Diagnostics`). */
  Diagnostics = 'diagnostics',
  /**
   * The browser sessions it opens offer files: the test kit's samples, the tree's own fixtures and the
   * documents a tester describes. Without it every `upload` is refused, whatever the application does.
   */
  Uploads = 'uploads',
}

/**
 * Every capability a runtime of this version reports through {@link SlotShellCommand.RuntimeInfo}.
 *
 * Not every {@link SlotRuntimeCapability}: `tests`, `browser`, `diagnostics` and `uploads` are reported only by
 * a runtime that implements them, so a publisher reporting this list never claims a command it cannot
 * answer.
 */
export const SLOT_RUNTIME_CAPABILITIES: readonly SlotRuntimeCapability[] = Object.freeze([
  SlotRuntimeCapability.Apps, SlotRuntimeCapability.RestartApp, SlotRuntimeCapability.Structure, SlotRuntimeCapability.Site,
])

/**
 * A ROLE in the target project, as it travels on the wire.
 *
 * Not a directory name. A role is resolved to a directory per LAYOUT (see `./layout.js`); nothing
 * may join these values onto a path.
 *
 * Two generations of vocabulary live here at once, and both arrive over the wire. `Frontend` and
 * `Backend` are v1's names — "the browser side" and "the server side" — and every already-published
 * slot still speaks them. `Api`, `Web` and `Worker` are what the current agent library sends, and
 * `Backend` means something DIFFERENT to it: v2 split the server in two, so `backend` is the shared
 * library that `api` and `worker` compile against, and `api` is the HTTP server. That is why the
 * mapping is per-layout rather than a rename.
 *
 * Every value any sender can produce must be a member. It was the three v1 names alone while the
 * library had already moved to five, and the role→directory fall-through then answered `common`
 * for `api`, `web` and `worker` alike — so a type check ran against the shared package instead of
 * the one under repair. Nothing failed; the answers were simply about another package.
 */
export enum SubProject {
  Common = 'common',
  /** v1: the browser app. v2 sends {@link Web} instead; kept because old slots still send this. */
  Frontend = 'frontend',
  /** v1: the HTTP server. v2: the shared library `api` and `worker` are built against. */
  Backend = 'backend',
  /** v2: the HTTP server. */
  Api = 'api',
  /** v2: the browser app. */
  Web = 'web',
  /** v2: the queue consumer. */
  Worker = 'worker',
}

/**
 * The ports a generated target binds, and the marker that tells its two identical processes apart.
 *
 * They are contract, not preference: the publisher composes the pod's environment from them, the
 * connector composes a local `.env` from the same values, and the target's own configuration reads
 * them back. A local run and a slot run therefore address the app the same way.
 */
export const TARGET_API_PORT = 3000
export const TARGET_WEB_PORT = 5173
export const TARGET_WORKER_PORT = 3003
export const TARGET_API_BASE = 'api'
/** The argv marker separating the worker process from the api's — both run the same `dist/index.js`. */
export const TARGET_WORKER_MARKER = '--viable-worker'
/**
 * The api's own marker, so a leftover can be told from the worker and the boot check.
 *
 * All three run `bun dist/index.js`, and reclaiming a port by that alone would kill whichever of
 * them happened to match. Only a LOCAL run passes it — in a pod the process is the container's and
 * a restart is Kubernetes's business.
 */
export const TARGET_API_MARKER = '--viable-api'
/** Port and schema the isolated boot check uses, so it never touches the serving backend. */
export const TARGET_BOOTCHECK_PORT = 3100
export const TARGET_BOOTCHECK_SCHEMA = 'bootcheck'
export const TARGET_BOOTCHECK_MARKER = '--viable-boot-check'

/**
 * The address a LOCAL target answers at.
 *
 * Stored on the slot record as `host` at creation and read back from there by everything that
 * routes, redirects or previews — never recomposed. A local slot's origin is `http://` because it
 * is a loopback address; every other slot kind is `https://`.
 */
export const LOCAL_SLOT_HOST = `localhost:${TARGET_WEB_PORT}`

/**
 * EXECUTOR-side ceilings: how long the process holding the tree may spend on one command.
 *
 * Applied by whoever actually runs the command — the publisher in a pod, the connector on a
 * developer's machine — so a wedged build fails the request instead of holding it open forever.
 */
export const COMMAND_DEADLINES: Record<string, number> = {
  [SlotShellCommand.Build]: 360_000,
  [SlotShellCommand.Validate]: 360_000,
  [SlotShellCommand.ValidateWithRenderer]: 360_000,
  [SlotShellCommand.ValidateBackend]: 360_000,
  [SlotShellCommand.BuildCommon]: 360_000,
  [SlotShellCommand.BootCheck]: 30_000,
  [SlotShellCommand.BootCheckStatus]: 10_000,
  [SlotShellCommand.DbSync]: 120_000,
  [SlotShellCommand.Bun]: 600_000,
  // A full re-resolve fetches every dependency again, with nothing left in the lockfile to
  // shortcut it — measurably longer than the incremental install `Bun` covers.
  [SlotShellCommand.Reinstall]: 900_000,
  // Eighteen file reads and a list of string comparisons. Anything slower than this means the
  // volume itself is not answering, which is not something a longer wait improves.
  [SlotShellCommand.Integrity]: 15_000,
  // One api process stopped and started again, waited out until it listens.
  [SlotShellCommand.RestartApp]: 120_000,
  // A capability list and the topology record — nothing is spawned.
  [SlotShellCommand.RuntimeInfo]: 10_000,
  // One worker process stopped and started again.
  [SlotShellCommand.RestartWorker]: 120_000,
  // The check job and the test stack are JOBS, like the boot check: a start spawns and returns, a
  // status is one read, a stop kills one process group. The job's own duration is bounded by the
  // `deadlineAt` its start carries, never by these.
  [SlotShellCommand.CheckJobStart]: 30_000,
  [SlotShellCommand.CheckJobStatus]: 10_000,
  [SlotShellCommand.CheckJobStop]: 30_000,
  [SlotShellCommand.TestStackUp]: 30_000,
  [SlotShellCommand.TestStackStatus]: 10_000,
  [SlotShellCommand.TestStackDown]: 30_000,
  // A Chromium launch and the first navigation of a single-page app.
  [SlotShellCommand.BrowserOpen]: 60_000,
  // One action, its wait (at most `BROWSER_SESSION_LIMITS.waitMs`) and the snapshot after it.
  [SlotShellCommand.BrowserAct]: 45_000,
  [SlotShellCommand.BrowserClose]: 15_000,
}

/**
 * What a {@link SlotShellCommand.Build} gains per app beyond `main`, on both bounds: every extra app
 * is one more web build and one more api build in the same chains.
 */
export const APP_BUILD_DEADLINE_STEP = 240_000

/**
 * What a {@link SlotShellCommand.Build} gains per runnable structure part beyond the pairs, on both
 * bounds: an api, a web or an extra worker is one more build in the same chains.
 */
export const PART_BUILD_DEADLINE_STEP = 120_000

export const DEFAULT_COMMAND_DEADLINE = 60_000

/**
 * EXECUTOR-side ceilings for the git commands whose real duration is not a git command's.
 *
 * Everything git does inside a slot is local and takes seconds — except a clone, which is a
 * network fetch of somebody else's repository and is measured in minutes. Bounding it by the
 * generic git deadline made a conversion's very first step fail on any repository large enough
 * to be worth converting.
 */
export const GIT_COMMAND_DEADLINES: Partial<Record<SlotGitCommand, number>> = {
  [SlotGitCommand.Clone]: 600_000,
}

/** What every other git command gets. The value the type-level branch used to hard-code. */
export const DEFAULT_GIT_COMMAND_DEADLINE = 60_000

/**
 * EXECUTOR-side ceilings for the file commands that walk or move a whole tree.
 *
 * The other file commands are one path each and finish in milliseconds; these three are bounded
 * by how big the tree is, which for an origin project is set by whoever wrote it.
 */
export const FILE_COMMAND_DEADLINES: Partial<Record<SlotFileCommand, number>> = {
  [SlotFileCommand.StatTree]: 120_000,
  [SlotFileCommand.Relocate]: 300_000,
  [SlotFileCommand.RemoveTree]: 120_000,
  [SlotFileCommand.ReadHead]: 30_000,
  // One bounded read, so the default figure — STATED, because a materials pass reads one per file
  // and the number is then a decision rather than an inheritance.
  [SlotFileCommand.ReadBinaryFile]: 30_000,
}

/** What every other file command gets. The value the type-level branch used to hard-code. */
export const DEFAULT_FILE_COMMAND_DEADLINE = 30_000

/**
 * EXECUTOR-side ceilings for the database commands that do more than one bounded read.
 *
 * A change is one statement under a 15 s timeout plus its ledger; a dump reads the whole app schema
 * under a 60 s one; a restore stops the backend, rewrites every table in one transaction under a
 * 120 s timeout and restarts the backend through its two-stage boot verdict. A repair and a reset copy the `app`
 * tables first, then run in one transaction; neither stops or starts a process.
 */
export const DATABASE_COMMAND_DEADLINES: Partial<Record<SlotDatabaseCommand, number>> = {
  [SlotDatabaseCommand.Change]: 45_000,
  [SlotDatabaseCommand.Dump]: 120_000,
  [SlotDatabaseCommand.Restore]: 420_000,
  // The copy of the tables and the statements, each under the repair's own statement timeout.
  [SlotDatabaseCommand.Repair]: 270_000,
  [SlotDatabaseCommand.Reset]: 270_000,
  [SlotDatabaseCommand.QueueRead]: 45_000,
  [SlotDatabaseCommand.QueueClear]: 90_000,
}

/** What `Info` and `Query` get. The value the type-level branch used to hard-code. */
export const DEFAULT_DATABASE_COMMAND_DEADLINE = 30_000

/**
 * CALLER-side ceilings per command type: how long the asker waits for an answer.
 *
 * Deliberately separate from {@link COMMAND_DEADLINES} and deliberately larger — the caller's
 * bound must outlast the executor's, or a command that failed cleanly inside its own deadline
 * reaches the caller as a timeout and the real reason is lost.
 */
export const COMMAND_TIMEOUTS: Partial<Record<SlotCommandType, number>> = {
  [SlotCommandType.Files]: 60_000,
  [SlotCommandType.Git]: 120_000,
  [SlotCommandType.Shell]: 1_200_000,
  [SlotCommandType.Database]: 45_000,
}

export const DEFAULT_COMMAND_TIMEOUT = 60_000

/**
 * Per-COMMAND caller ceilings, for the shell commands whose real duration is known.
 *
 * The type-level ceiling has to cover `bun install`, so every shell command inherited twenty
 * minutes — including a boot check the executor itself caps at eight, and a build it caps at
 * five. When one of them wedged, the caller waited out the twenty regardless, and the story it
 * belonged to sat frozen for the whole of it. A command with a known duration gets a bound close
 * to that duration; anything not listed keeps the generous type default, which is what an
 * install still needs.
 */
export const SHELL_COMMAND_TIMEOUTS: Record<string, number> = {
  [SlotShellCommand.BootCheck]: 45_000,        // starts the job and returns
  [SlotShellCommand.BootCheckStatus]: 15_000,  // one status read
  [SlotShellCommand.Build]: 380_000,           // executor BUILD_TIMEOUT (300s) + margin
  [SlotShellCommand.Validate]: 380_000,
  [SlotShellCommand.ValidateWithRenderer]: 380_000,
  [SlotShellCommand.ValidateBackend]: 380_000,
  [SlotShellCommand.BuildCommon]: 380_000,
  [SlotShellCommand.DbSync]: 130_000,
  [SlotShellCommand.Reinstall]: 920_000,      // executor deadline (900s) + margin
  [SlotShellCommand.Integrity]: 25_000,       // executor deadline (15s) + margin
  [SlotShellCommand.RestartApp]: 160_000,     // executor deadline (120s) + margin
  [SlotShellCommand.RuntimeInfo]: 15_000,     // one read
  [SlotShellCommand.RestartWorker]: 160_000,  // executor deadline (120s) + margin
  [SlotShellCommand.CheckJobStart]: 45_000,   // starts the job and returns
  [SlotShellCommand.CheckJobStatus]: 15_000,  // one status read
  [SlotShellCommand.CheckJobStop]: 45_000,
  [SlotShellCommand.TestStackUp]: 45_000,     // starts the stack and returns
  [SlotShellCommand.TestStackStatus]: 15_000, // one status read
  [SlotShellCommand.TestStackDown]: 45_000,
  [SlotShellCommand.BrowserOpen]: 100_000,    // executor deadline (60s) + margin
  [SlotShellCommand.BrowserAct]: 85_000,      // executor deadline (45s) + margin
  [SlotShellCommand.BrowserClose]: 25_000,
}

/**
 * Per-COMMAND caller ceilings for git and for files.
 *
 * Each is its executor deadline plus the same 40 s margin: the caller's bound must outlast the
 * executor's, or a command that failed cleanly inside its own deadline reaches the caller as a
 * timeout and the real reason — the one the executor took the trouble to produce — is lost.
 */
export const GIT_COMMAND_TIMEOUTS: Partial<Record<SlotGitCommand, number>> = {
  [SlotGitCommand.Clone]: 640_000,
}

export const FILE_COMMAND_TIMEOUTS: Partial<Record<SlotFileCommand, number>> = {
  [SlotFileCommand.StatTree]: 160_000,
  [SlotFileCommand.Relocate]: 340_000,
  [SlotFileCommand.RemoveTree]: 160_000,
  [SlotFileCommand.ReadHead]: 70_000,
  [SlotFileCommand.ReadBinaryFile]: 70_000,
}

/** The database commands' caller ceilings: each executor deadline plus the same 40 s margin. */
export const DATABASE_COMMAND_TIMEOUTS: Partial<Record<SlotDatabaseCommand, number>> = {
  [SlotDatabaseCommand.Change]: 85_000,
  [SlotDatabaseCommand.Dump]: 160_000,
  [SlotDatabaseCommand.Restore]: 460_000,
  [SlotDatabaseCommand.Repair]: 310_000,
  [SlotDatabaseCommand.Reset]: 310_000,
  [SlotDatabaseCommand.QueueRead]: 85_000,
  [SlotDatabaseCommand.QueueClear]: 130_000,
}

/**
 * The binary transport ceiling, one value for every executor and every caller: 12 MiB of bytes,
 * which is 16 MiB of base64 characters. `WriteBinaryFile` refuses a longer payload and
 * `ReadBinaryFile` a larger file, so anything written can be read back through the same channel.
 */
export const SLOT_BINARY_MAX_BYTES = 12 * 1024 * 1024

/** {@link SLOT_BINARY_MAX_BYTES} as base64 characters (4 per 3 bytes). */
export const SLOT_BINARY_MAX_BASE64_CHARS = 16 * 1024 * 1024

/**
 * The one marker per layout, chosen because it exists in that layout and in no other.
 *
 * `sources/api` cannot appear in a v1 tree and `packages/backend` cannot appear in a v2 one, so a
 * single `stat` settles it. Deliberately not `sources/` alone: v1 packages each have their own
 * `src`, and a directory name that differs by one letter is not something to hang a runtime path
 * resolution on. Ordered — the first marker found wins.
 */
export const LAYOUT_MARKERS: Array<[TargetLayout, string]> = [
  [TargetLayout.V2, 'sources/api'],
  [TargetLayout.V1, 'packages/backend'],
]
