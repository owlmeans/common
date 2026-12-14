import type { Locator, Page } from 'playwright'
import type {
  BrowserCaptureList, BrowserConsoleEntry, BrowserConsoleFilter, BrowserNetworkEntry, BrowserNetworkFilter,
  BrowserSession, BrowserSessionBounds, BrowserSessionLimits, BrowserSnapshot, BrowserTarget, BrowserUnnamedElement,
} from './types.js'

/** What one session runs with, settled by the helper that opens it. */
export interface SessionSettings {
  id: string
  baseUrl?: string
  artifactsDir: string
  limits: BrowserSessionLimits
  bounds: BrowserSessionBounds
  /** Actions answer with the page's snapshot. */
  snapshots: boolean
  /** The folder `upload` chooses files from; none: `upload` is refused. */
  uploadRoot?: string
}

/** The files an `upload` may choose: inside the session's upload folder, regular files only. */
export interface UploadFiles {
  /** Each file's real path, in order; throws a `BrowserSessionError` naming the first that is not one. */
  resolve: (files: string[]) => Promise<string[]>
}

/** An open (or recently closed) session and its envelope dispatch. */
export interface SessionEntry {
  session: BrowserSession
  dispatch: SessionDispatch
}

/** Playwright's ARIA role union, which it does not export by name (indexed access: a `type`). */
export type AriaRole = Parameters<Page['getByRole']>[0]

/** The capture positions an action started at. */
export interface CaptureMark {
  console: number
  network: number
}

/** The page's console and network, kept in bounded buffers from the session's start. */
export interface SessionCapture {
  mark: () => CaptureMark
  /** Console errors and failed requests captured after `mark`. */
  since: (mark: CaptureMark) => { consoleErrors: number, failedRequests: number }
  console: (filter?: BrowserConsoleFilter) => BrowserCaptureList<BrowserConsoleEntry>
  network: (filter?: BrowserNetworkFilter) => BrowserCaptureList<BrowserNetworkEntry>
  /** Capture another page of the session too (a tab it opened), into the same buffers. */
  attach: (page: Page) => void
  /** Stop listening to every page (the session closed). */
  detach: () => void
}

/** The page's aria snapshots in AI mode — refs on every addressable element. */
export interface SessionSnapshot {
  /** The page (or one element's subtree), bounded, with its unnamed interactive elements. */
  take: (options?: { locator?: Locator, depth?: number }) => Promise<BrowserSnapshot>
  /** The page's interactive elements without an accessible name, from a fresh snapshot. */
  unnamed: () => Promise<BrowserUnnamedElement[]>
}

/** Targets turned into locators — by ref, role and name, or label; never by markup. */
export interface TargetLocator {
  /** The target's locator; throws a `BrowserSessionError` for a target that is not one. */
  locatorOf: (target: BrowserTarget) => Locator
  /** The locator once exactly one element matches (waiting at most `timeoutMs` for one), else an actionable error. */
  resolve: (target: BrowserTarget, timeoutMs: number) => Promise<Locator>
  /** The target in words, for messages. */
  describe: (target: BrowserTarget) => string
}

/** One envelope action run against a session: its arguments checked, its answer as the wire carries it. */
export interface SessionDispatch {
  /** `ok` with the action's result, or `ok: false` with why; never throws. */
  run: (action: string, args?: Record<string, unknown>) => Promise<{ ok: boolean, result?: unknown, error?: string }>
}

/** The part of a page element `upload` reads to tell a file input (or its label) from any other control. */
export interface FileControlShape {
  tagName?: string
  type?: string
  /** A label's control. */
  control?: FileControlShape | null
}
