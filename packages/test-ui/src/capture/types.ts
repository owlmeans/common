import type { Page } from 'playwright'
import type { BrowserConsoleLevel } from './consts.js'

/** What a capture keeps and returns: its buffers, its lists and every text and URL it records are cut to these. */
export interface BrowserCaptureBounds {
  /** Console entries kept (the oldest are dropped first). */
  consoleEntries: number
  /** Network entries kept (the oldest are dropped first). */
  networkEntries: number
  /** Entries one `console` or `network` call returns at most (the newest). */
  listLimit: number
  /** Bytes (UTF-8) of one console text or error message. */
  textBytes: number
  /** Characters of one recorded URL. */
  urlChars: number
}

/** Cut a text to at most `maxBytes` UTF-8 bytes, the cut marked. */
export interface BrowserTextCut {
  (text: string, maxBytes: number): string
}

export interface BrowserConsoleEntry {
  /** Capture order. */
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
  /** What a refused call (`xhr`, `fetch`; a 4xx or 5xx status) answered — only with {@link BrowserCaptureOptions.answerOf}. */
  answer?: string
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

/** Where a capture's two lists stood — what `since` counts from. */
export interface BrowserCaptureMark {
  console: number
  network: number
}

/** A console entry as a capture keeps it: the listed entry and the console method behind it. */
export interface BrowserCapturedConsoleEntry extends BrowserConsoleEntry {
  /** The console method (`log`, `warning`, `error`, …), or `pageerror`. */
  type: string
}

/** Every entry a capture still keeps, oldest first. */
export interface BrowserCaptured {
  console: BrowserCapturedConsoleEntry[]
  network: BrowserNetworkEntry[]
}

export interface BrowserCaptureOptions {
  /**
   * Default `BROWSER_CAPTURE_BOUNDS`; a capture keeps `consoleEntries` and `networkEntries`, lists at most
   * `listLimit`, and cuts a text to `textBytes` and a URL to `urlChars`.
   */
  bounds?: Partial<BrowserCaptureBounds>
  /**
   * Record URLs without their query or fragment, and a `data:` location as `data:…` — for artifacts a person
   * may pass on. Default: as requested.
   */
  bareUrls?: boolean
  /**
   * How a console text, an error message and a failure are cut to `textBytes`. Default: at a whole
   * character, ending with `…`. A caller whose reports have their own truncation mark passes its cut.
   */
  cut?: BrowserTextCut
  /**
   * Record what a refused call (`xhr`, `fetch`; a 4xx or 5xx status) answered: takes the text of its body and gives
   * what to keep (`''`: nothing), cut to `textBytes`. The entry has it once the body is read. Default: not recorded.
   */
  answerOf?: BrowserAnswerReader
}

/** What to keep of a refused call's body. */
export interface BrowserAnswerReader {
  (body: string): string
}

/**
 * The console and network of a page and of every page attached after it (the tabs it opens), in ring
 * buffers. `data:` requests are not recorded.
 */
export interface BrowserCapture {
  mark: () => BrowserCaptureMark
  /** Console errors and failed requests captured after `mark`. */
  since: (mark: BrowserCaptureMark) => { consoleErrors: number, failedRequests: number }
  /** @throws {BrowserCaptureError} an unknown level. */
  console: (filter?: BrowserConsoleFilter) => BrowserCaptureList<BrowserConsoleEntry>
  /** @throws {BrowserCaptureError} a `urlPattern` that is no regular expression. */
  network: (filter?: BrowserNetworkFilter) => BrowserCaptureList<BrowserNetworkEntry>
  /** Everything kept, unfiltered — what an artifact of a failed test records. */
  entries: () => BrowserCaptured
  /** Capture another page too (a tab the first opened), into the same buffers; once per page. */
  attach: (page: Page) => void
  /** Stop listening to every page. */
  detach: () => void
}

/** A bounded list: the newest matching entries, and how many were left out. */
export interface BrowserCaptureList<T> {
  entries: T[]
  /** Matching entries older than the returned ones. */
  more: number
  /** Entries dropped from the capture's buffer since it started (matching or not). */
  dropped: number
}
