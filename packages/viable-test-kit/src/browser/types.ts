import type { BrowserContext, Locator, Page } from 'playwright'
import type { BrowserViewport, TestArtifact, TestIdentity, TestStackApp } from '@owlmeans/viable-common'
import type { TestPersona } from '../personas/types.js'

/**
 * The identities file's entry (`VIABLE_TEST_IDENTITIES`; the reader takes `key` as `persona` too) and
 * the artifacts sidecar: the executor's contract, declared once in `@owlmeans/viable-common`.
 */
export type { TestArtifactsEntry, TestArtifactsSidecar, TestIdentity, TestIdentityCookie } from '@owlmeans/viable-common'

/** Reads a `VIABLE_TEST_IDENTITIES` file. */
export interface TestIdentitiesHelper {
  /**
   * Its identities: a JSON list, or `{ identities: [...] }`; `key` is read as `persona`, `login_hint` as
   * `loginHint`, and a `cookies` list (an IAM mock's older file) as the `cookie` on the issuer's host.
   * Throws `TestKitMisconfigured` for a file that is not one.
   */
  read: (path: string) => TestIdentity[]
}

/** One console line of a page. */
export interface TestConsoleEntry {
  at: string
  /** The console method, or `pageerror` for an uncaught error. */
  type: string
  text: string
  location?: string
}

/** One network exchange of a page — the URL without query or fragment. */
export interface TestNetworkEntry {
  at: string
  method: string
  url: string
  status?: number
  failure?: string
  resource?: string
}

/** A page of its own browser context, with its console and network captured. */
export interface TestBrowserSession {
  readonly page: Page
  readonly context: BrowserContext
  /** The app it opened for; null when the stack has no apps. */
  readonly app: TestStackApp | null
  console: () => TestConsoleEntry[]
  network: () => TestNetworkEntry[]
  /** Go to a path: absolute (`/x`) on the app's web origin, relative against its web URL. */
  goto: (path?: string) => Promise<void>
  /** Close its context; idempotent. */
  close: () => Promise<void>
}

export interface TestOpenOptions {
  app?: string
  viewport?: BrowserViewport
  locale?: string
  timezoneId?: string
}

export interface TestSignInOptions {
  /**
   * Where to start: absent, the path `signedOutGate` last opened on this page (the gate the test just met),
   * else the persona's area, else `/`.
   */
  path?: string
  /** The `data-login-method` to choose; the first when absent. */
  method?: string
  timeoutMs?: number
}

/** What a signed-out visitor met at a signed-in area. */
export interface TestSignedOutGate {
  /** The gate's loading state was painted. */
  loading: boolean
  /** The sign-in screen came next. */
  signIn: boolean
}

export interface TestDialogWaitOptions {
  /** The dialog's accessible name; the newest open dialog when absent. */
  name?: string | RegExp
  timeoutMs?: number
}

/** The one `RecordDialog` (and every panel dialog) of a page. */
export interface TestRecordDialogHelper {
  /** The open dialog, once its entry animation has finished. */
  wait: (opts?: TestDialogWaitOptions) => Promise<Locator>
  /** Close it by its close control and wait until it is gone. */
  close: (dialog?: Locator) => Promise<void>
  /** Click outside it — after its entry animation — and wait until it is gone. */
  clickOutside: (dialog?: Locator) => Promise<void>
}

/** The body of a browser test. */
export interface TestBrowserBody {
  (session: TestBrowserSession): Promise<void> | void
}

export interface TestBrowserTestOptions {
  app?: string
  /** Signed in as before the body runs. */
  persona?: string | TestPersona
  timeoutMs?: number
  /** The test file for the sidecar; read from the call stack when absent. */
  file?: string
}

export interface TestBrowserKitOptions {
  apps: () => readonly TestStackApp[]
  personas: () => readonly TestPersona[]
  /** The identities file; `VIABLE_TEST_IDENTITIES` when absent. */
  identities?: string
  /** The artifacts directory; `VIABLE_TEST_ARTIFACTS`, else `.viable/artifacts`. */
  artifacts?: string
  /** Chromium flags (`VIABLE_CHROMIUM_ARGS`). */
  chromiumArgs?: readonly string[]
  viewport?: BrowserViewport
  locale?: string
  timezoneId?: string
}

/** Browser tests of a target: fixed pages, persona sign-in, the gates and dialogs, failure artifacts. */
export interface TestBrowserKit {
  /** A fresh page: fixed viewport, locale, time zone and reduced motion; console and network captured. */
  open: (opts?: TestOpenOptions) => Promise<TestBrowserSession>
  /**
   * Sign in as a persona through the test IAM: its cookie or `login_hint` when its identity has one,
   * else its button in the persona picker; the consent dialogs answered on the way. A guest is left as
   * it is. Without `opts.path` it starts where `signedOutGate` last stood on this page. Throws
   * `TestKitMisconfigured` for a persona with no identity.
   */
  signIn: (page: Page | TestBrowserSession, persona: string | TestPersona, opts?: TestSignInOptions) => Promise<void>
  /**
   * Visit a signed-in area signed out: whether the loading state showed, then the sign-in screen. The path
   * is remembered for the page: a following `signIn` without a `path` signs in from it.
   */
  signedOutGate: (page: Page | TestBrowserSession, path: string, opts?: { timeoutMs?: number }) => Promise<TestSignedOutGate>
  /** The dialog helper of a page. */
  dialogs: (page: Page | TestBrowserSession) => TestRecordDialogHelper
  /**
   * A `bun test` case over a fresh page (signed in as `persona` when given); on failure its screenshot,
   * console and network are saved and recorded in the sidecar before the failure is rethrown.
   */
  test: (name: string, body: TestBrowserBody, opts?: TestBrowserTestOptions) => void
  /** Save a session's screenshot, console and network now and record them under `name`. */
  capture: (session: TestBrowserSession, name: string, file?: string) => Promise<TestArtifact[]>
  /** The identities file's entries; `[]` when there is none. */
  identities: () => TestIdentity[]
  /** Close the shared browser. */
  close: () => Promise<void>
}
