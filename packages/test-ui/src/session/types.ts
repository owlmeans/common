import type { Browser, BrowserContext, LaunchOptions } from 'playwright'
import type { BrowserActArgs, BrowserAnswer, BrowserViewport } from '@owlmeans/viable-common'
import type { BrowserCloseReason, BrowserConsoleLevel } from './consts.js'

/**
 * How many sessions may be open at once and how long one lives: `BROWSER_SESSION_LIMITS` of
 * `@owlmeans/viable-common` by default.
 */
export interface BrowserSessionLimits {
  /** Open sessions at once (a third `open` is refused). */
  sessions: number
  /** A session no call touched for this long is closed. */
  idleMs: number
  /** A session is closed this long after it opened, whatever it is doing. */
  totalMs: number
  /** The longest any one wait may take — a navigation, `waitFor`, an action's wait for its element. */
  waitMs: number
}

/** What a session returns inline: every list, text and snapshot is cut to these. */
export interface BrowserSessionBounds {
  /** A snapshot's characters; a longer one is cut at a line and ends with a truncation mark. */
  snapshotChars: number
  /** Unnamed elements a snapshot lists. */
  unnamedEntries: number
  /** Console entries kept (the oldest are dropped first). */
  consoleEntries: number
  /** Network entries kept (the oldest are dropped first). */
  networkEntries: number
  /** Entries one `console` or `network` call returns at most (the newest). */
  listLimit: number
  /** Bytes of one console text or error message. */
  textBytes: number
  /** Characters of one recorded URL. */
  urlChars: number
  /** Bytes of an `evaluate` result (its JSON). */
  evaluateBytes: number
  /** How long an action waits for its element and for itself (capped by `waitMs`). */
  actionMs: number
  /** How long a snapshot may take. */
  snapshotMs: number
  /** How long an `evaluate` may run (capped by `waitMs`). */
  evaluateMs: number
}

/**
 * An element, addressed the way a person finds it — never by a CSS class or a DOM path. Exactly one
 * of `ref`, `role` and `label`.
 */
export interface BrowserTarget {
  /** A ref from the latest snapshot (`e5`; `f1e3` inside a frame). */
  ref?: string
  /** An ARIA role (`button`, `link`, `textbox`, `dialog`, …), narrowed by `name`. */
  role?: string
  /** The accessible name of the `role` target. */
  name?: string
  /** A form control, by the text of its label. */
  label?: string
  /** `name` and `label` match the whole text, case-sensitively; by default a case-insensitive part. */
  exact?: boolean
  /** Look only inside this element — a dialog, a form, a region. Ignored by a `ref`. */
  within?: BrowserTarget
  /** What the caller means by the element, for messages. */
  element?: string
}

/** One form field of {@link BrowserSession.fillForm}. */
export interface BrowserFormField {
  target: BrowserTarget
  /** Text is filled in, a boolean checks or unchecks, a list selects options (by value or label). */
  value: string | boolean | string[]
}

/** An interactive element the page gives no accessible name — an app gap, never worked around. */
export interface BrowserUnnamedElement {
  role: string
  ref?: string
}

/** The page as its accessibility tree, with a ref on every element an action can address. */
export interface BrowserSnapshot {
  url: string
  title: string
  /** The aria snapshot (YAML) with `[ref=eN]` marks; cut at a line to `snapshotChars`. */
  yaml: string
  truncated: boolean
  /** The snapshot's full length before any cut. */
  chars: number
  /** Interactive elements without an accessible name (at most `unnamedEntries`). */
  unnamed: BrowserUnnamedElement[]
}

export interface BrowserSnapshotOptions {
  /** Only this element's subtree. */
  target?: BrowserTarget
  /** At most this many levels. */
  depth?: number
}

/** What every action answers: whether it worked, where the page is now, and what it looks like. */
export interface BrowserActionResult {
  ok: boolean
  url: string
  /** An actionable sentence when `ok` is false. */
  error?: string
  /** `navigate`: the document's HTTP status. */
  status?: number
  /** The page after the action (unless the session opened with `snapshots: false`). */
  snapshot?: BrowserSnapshot
  /** Console errors (uncaught page errors included) since the action started. */
  newConsoleErrors: number
  /** Requests that failed or answered 4xx/5xx since the action started. */
  newFailedRequests: number
  /** Tabs the action opened — the session went on in the newest; absent when none. */
  newTabs?: number
  /** The session's open tabs, when more than one. */
  tabs?: number
}

export interface BrowserClickOptions {
  double?: boolean
}

export interface BrowserTypeOptions {
  /** Press Enter after the text. */
  submit?: boolean
  /** Type key by key (for inputs that react per key) instead of filling at once. */
  slowly?: boolean
}

/**
 * The conditions one `waitFor` waits on, all within one deadline (`timeMs`, default `actionMs`, at
 * most `waitMs`). At least one.
 */
export interface BrowserWaitCondition {
  /** This text is visible. */
  text?: string
  /** No visible element shows this text. */
  textGone?: string
  /** This element is visible. */
  target?: BrowserTarget
  /** This element is hidden or gone. */
  targetGone?: BrowserTarget
  timeMs?: number
}

export interface BrowserEvaluateOptions {
  /** At most `waitMs`; default `evaluateMs`. */
  timeMs?: number
}

/** An `evaluate` result: the value as JSON, cut to `evaluateBytes`. */
export interface BrowserEvaluateResult {
  value: string
  truncated: boolean
}

export interface BrowserScreenshotOptions {
  /** Only this element. */
  target?: BrowserTarget
  fullPage?: boolean
  /** The file's name part (letters, digits, `.`, `_`, `-`). */
  name?: string
}

/** A screenshot written as a PNG file under the session's artifacts folder. */
export interface BrowserScreenshot {
  path: string
  bytes: number
}

export interface BrowserConsoleEntry {
  /** Capture order inside the session. */
  seq: number
  at: number
  level: BrowserConsoleLevel
  /** `pageerror`: an uncaught exception, not a console call. */
  kind: 'console' | 'pageerror'
  text: string
  /** `url:line` of the call, when known. */
  location?: string
}

export interface BrowserConsoleFilter {
  /** This level and the more severe ones; default `info` (everything but debug). */
  level?: BrowserConsoleLevel
  /** At most `listLimit`. */
  limit?: number
}

export interface BrowserNetworkEntry {
  seq: number
  at: number
  method: string
  url: string
  /** `null` when the request failed before an answer. */
  status: number | null
  resourceType: string
  /** Why it failed (`net::ERR_…`). */
  failure?: string
}

export interface BrowserNetworkFilter {
  /** A regular expression the URL must match. */
  urlPattern?: string
  /** Only failed requests and 4xx/5xx answers. */
  failedOnly?: boolean
  /** Images, styles, fonts, scripts and media too (failed ones are always listed). */
  includeStatic?: boolean
  /** At most `listLimit`. */
  limit?: number
}

/** A bounded list: the newest matching entries, and how many were left out. */
export interface BrowserCaptureList<T> {
  entries: T[]
  /** Matching entries older than the returned ones. */
  more: number
  /** Entries dropped from the session's buffer since it opened (matching or not). */
  dropped: number
}

/**
 * One browser page in its own context, driven the way an accessibility-snapshot agent drives it:
 * every action answers with the page's snapshot, elements are addressed by ref, role and name, or
 * label, every wait has a deadline, and every output is bounded.
 *
 * Actions never throw: a failure is `ok: false` with an actionable `error`. `snapshot`,
 * `evaluate` and `screenshot` throw a `BrowserSessionError`; `console` and `network` still answer
 * after the session closed. Calls run one at a time.
 */
export interface BrowserSession {
  readonly id: string
  readonly openedAt: number
  /** Where screenshots are written. */
  readonly artifactsDir: string
  /** Open a URL (absolute http(s), or relative to the session's `baseUrl`); waits for the DOM, not every subresource. */
  navigate: (url: string) => Promise<BrowserActionResult>
  /** The previous page of the history. */
  back: () => Promise<BrowserActionResult>
  snapshot: (options?: BrowserSnapshotOptions) => Promise<BrowserSnapshot>
  click: (target: BrowserTarget, options?: BrowserClickOptions) => Promise<BrowserActionResult>
  /** Replace a field's text (or type it key by key). */
  type: (target: BrowserTarget, text: string, options?: BrowserTypeOptions) => Promise<BrowserActionResult>
  /** Several fields in order; stops at the first that fails. */
  fillForm: (fields: BrowserFormField[]) => Promise<BrowserActionResult>
  /** Options of a select or listbox, by value or label. */
  select: (target: BrowserTarget, values: string[]) => Promise<BrowserActionResult>
  /** Check (default) or uncheck a checkbox, radio or switch. */
  check: (target: BrowserTarget, checked?: boolean) => Promise<BrowserActionResult>
  /** A key (`Enter`, `Escape`, `Control+A`), on an element or on the focused one. */
  press: (key: string, target?: BrowserTarget) => Promise<BrowserActionResult>
  hover: (target: BrowserTarget) => Promise<BrowserActionResult>
  /**
   * Choose files for a file control, as a person picks them in the file dialog: `target` is the file input
   * (or its label), or the control that opens the dialog (an "Attach" button). `files` are paths inside the
   * session's `uploadRoot` (relative to it); refused without one, or for a path that leaves it.
   */
  upload: (target: BrowserTarget, files: string[]) => Promise<BrowserActionResult>
  waitFor: (condition: BrowserWaitCondition) => Promise<BrowserActionResult>
  /**
   * A JavaScript expression (or a function's source, called without arguments) in the page; JSON back.
   * For the code that holds the session (a spec checking the page); not an envelope action.
   */
  evaluate: (expression: string, options?: BrowserEvaluateOptions) => Promise<BrowserEvaluateResult>
  screenshot: (options?: BrowserScreenshotOptions) => Promise<BrowserScreenshot>
  console: (filter?: BrowserConsoleFilter) => Promise<BrowserCaptureList<BrowserConsoleEntry>>
  network: (filter?: BrowserNetworkFilter) => Promise<BrowserCaptureList<BrowserNetworkEntry>>
  /** Close the session's context; idempotent. */
  close: () => Promise<void>
  isClosed: () => boolean
  /** Why it closed — by `close`, by a limit, or because the page went away. */
  whenClosed: () => Promise<BrowserCloseReason>
}

/** How one session opens. */
export interface BrowserSessionOptions {
  /** Default: a generated `bs-…` id. */
  id?: string
  /** Relative URLs resolve against it. */
  baseUrl?: string
  /** Opened right away; a failed first navigation closes the session and `open` throws. */
  url?: string
  /** Default 1280×800. */
  viewport?: BrowserViewport
  /** Default `en-US`. */
  locale?: string
  /** Default `UTC`. */
  timezoneId?: string
  /** Default `light`. */
  colorScheme?: 'light' | 'dark'
  /** A touch screen (coarse pointer) instead of a mouse. */
  touch?: boolean
  /** Actions answer with the page's snapshot (default true). */
  snapshots?: boolean
  /** Default: `<tmp>/owlmeans-browser/<id>`. */
  artifactsDir?: string
  /** The folder `upload` chooses files from; default the helper's `uploadRoot`, else none (`upload` refused). */
  uploadRoot?: string
  bounds?: Partial<BrowserSessionBounds>
  /** In-process only: prepare the context before its page opens (init scripts, routes, storage). */
  prepare?: (context: BrowserContext) => Promise<void>
}

export interface BrowserSessionHelperOptions {
  /** Default `BROWSER_SESSION_LIMITS`. */
  limits?: Partial<BrowserSessionLimits>
  /** The browser sessions open contexts in; default the shared one of `browserHelper.launchBrowser(launch)`. */
  browser?: () => Promise<Browser>
  /** Launch options for the shared browser (e.g. `args` from `VIABLE_CHROMIUM_ARGS`). */
  launch?: LaunchOptions
  /** The parent of every session's artifacts folder; default `<tmp>/owlmeans-browser`. */
  artifactsDir?: string
  /** The folder every session's `upload` chooses files from, unless a session names its own; default none. */
  uploadRoot?: string
}

/**
 * The browser sessions of one process, within `BrowserSessionLimits`, and the browser commands'
 * wire: `act({ session, action, args })` runs one action of {@link BrowserAction} and answers a
 * `BrowserAnswer`.
 */
export interface BrowserSessionHelper {
  readonly limits: BrowserSessionLimits
  /** Open a session in a fresh context; throws a `BrowserSessionError` when `limits.sessions` are open. */
  open: (options?: BrowserSessionOptions) => Promise<BrowserSession>
  get: (id: string) => BrowserSession | undefined
  /** Open sessions. */
  count: () => number
  /** One action of the envelope; never throws. */
  act: (envelope: BrowserActArgs) => Promise<BrowserAnswer>
  /** Close one session; never throws, idempotent. */
  close: (id: string) => Promise<BrowserAnswer>
  closeAll: () => Promise<void>
}
