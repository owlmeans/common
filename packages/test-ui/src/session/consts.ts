import type { BrowserSessionBounds } from './types.js'

/**
 * The actions of a browser session — the `action` of a `BrowserActArgs` envelope. Script in the page
 * (`BrowserSession.evaluate`) is no envelope action: a caller over the wire acts as a person does.
 */
export enum BrowserAction {
  Navigate = 'navigate',
  Back = 'back',
  Snapshot = 'snapshot',
  Click = 'click',
  Type = 'type',
  FillForm = 'fillForm',
  Select = 'select',
  Check = 'check',
  Press = 'press',
  Hover = 'hover',
  WaitFor = 'waitFor',
  Screenshot = 'screenshot',
  Console = 'console',
  Network = 'network',
  Close = 'close',
  /** Choose files for a file control, from the session's upload folder (`uploadRoot`). */
  Upload = 'upload',
}

/** Why a session closed. */
export enum BrowserCloseReason {
  Closed = 'closed',
  Idle = 'idle',
  Total = 'total',
  /** The page closed or crashed underneath the session. */
  Gone = 'gone',
}

/** Console levels, the most severe first. */
export enum BrowserConsoleLevel {
  Error = 'error',
  Warning = 'warning',
  Info = 'info',
  Debug = 'debug',
}

/** Every {@link BrowserAction}. */
export const BROWSER_ACTIONS: readonly BrowserAction[] = Object.freeze(Object.values(BrowserAction))

/** {@link BrowserConsoleLevel}s by severity: a filter keeps its own level and every one before it. */
export const BROWSER_CONSOLE_LEVELS: readonly BrowserConsoleLevel[] = Object.freeze([
  BrowserConsoleLevel.Error, BrowserConsoleLevel.Warning, BrowserConsoleLevel.Info, BrowserConsoleLevel.Debug,
])

/** The fixed browser a session opens: one viewport, locale, timezone and no motion, so runs compare. */
export const BROWSER_SESSION_DEFAULTS = Object.freeze({
  viewport: Object.freeze({ width: 1280, height: 800 }),
  locale: 'en-US',
  timezoneId: 'UTC',
  colorScheme: 'light' as const,
  reducedMotion: 'reduce' as const,
})

/**
 * The inline bounds. An action (≤ `actionMs`, ≤ `waitMs`) plus the snapshot after it (≤ `snapshotMs`)
 * fits the executor's `BrowserAct` deadline (45 s).
 */
export const BROWSER_SESSION_BOUNDS: BrowserSessionBounds = Object.freeze({
  snapshotChars: 24_000,
  unnamedEntries: 50,
  consoleEntries: 200,
  networkEntries: 300,
  listLimit: 50,
  textBytes: 2_048,
  urlChars: 500,
  evaluateBytes: 4_096,
  actionMs: 10_000,
  snapshotMs: 10_000,
  evaluateMs: 5_000,
})

/** Where sessions write their artifacts, under the system's temporary folder. */
export const BROWSER_ARTIFACTS_FOLDER = 'owlmeans-browser'

/** A generated session id's prefix. */
export const BROWSER_SESSION_ID_PREFIX = 'bs-'

/** Closed sessions still answered (why they closed; their console and network) — the newest. */
export const BROWSER_RECENT_SESSIONS = 16

/**
 * Roles a person reaches by name: such an element without an accessible name is reported by every
 * snapshot (an app gap, never worked around).
 */
export const BROWSER_NAMED_ROLES: readonly string[] = Object.freeze([
  'button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'switch', 'combobox', 'listbox',
  'slider', 'spinbutton', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'treeitem',
])

/** Resource types a network listing leaves out unless asked (`includeStatic`) or failed. */
export const BROWSER_STATIC_RESOURCES: readonly string[] =
  Object.freeze(['image', 'stylesheet', 'font', 'script', 'media', 'manifest', 'texttrack'])

/** Target keys that address by markup: refused with an explanation, never interpreted. */
export const BROWSER_REFUSED_TARGET_KEYS: readonly string[] =
  Object.freeze(['selector', 'css', 'xpath', 'class', 'className', 'testId', 'nth'])

/** How deep `within` may nest. */
export const BROWSER_TARGET_MAX_DEPTH = 3

/** A ref of an AI-mode aria snapshot: `e5`, or `f1e3` inside a frame. */
export const BROWSER_REF_PATTERN = /^(?:f\d+)?e\d+$/

/** The URL schemes a session navigates to (relative URLs resolve against its `baseUrl`). */
export const BROWSER_URL_SCHEMES: readonly string[] = Object.freeze(['http:', 'https:', 'about:'])

/** What a cut snapshot ends with — and what to do instead. */
export const BROWSER_SNAPSHOT_TRUNCATION_HINT =
  'more characters not shown — snapshot a part of the page ({ target }) or fewer levels ({ depth })'
