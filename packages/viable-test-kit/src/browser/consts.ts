import type { BrowserViewport } from '@owlmeans/viable-common'

/** The viewport every test page opens with. */
export const TEST_BROWSER_VIEWPORT: BrowserViewport = Object.freeze({ width: 1280, height: 800 })

/** The locale every test page opens with. */
export const TEST_BROWSER_LOCALE = 'en-US'

/** The time zone every test page opens with. */
export const TEST_BROWSER_TIMEZONE = 'UTC'

/** How long a sign-in may take, end to end. */
export const TEST_SIGN_IN_TIMEOUT_MS = 30_000

/** How long a dialog may take to open and settle. */
export const TEST_DIALOG_TIMEOUT_MS = 10_000

/** A browser test's own timeout (`kit.browser.test`). */
export const TEST_BROWSER_TEST_TIMEOUT_MS = 120_000

/** The sign-in screen's methods (`@owlmeans/web-panel` login screen). */
export const LOGIN_METHOD_SELECTOR = '[data-login-method]'

/** The terms box a sign-in screen may ask to tick. */
export const LOGIN_TERMS_SELECTOR = '[data-login-terms]'

/** The signed-in gate's wrapper while it checks or leaves (`<SignedInArea>` / `RequireAuth`). */
export const REQUIRE_AUTH_SELECTOR = '[data-require-auth]'

/** The panel's loading state. */
export const PANEL_LOADING_SELECTOR = '[data-panel-loading]'

/** The post-sign-in marketing-consent step (`@owlmeans/web-marketing-consent`). */
export const MARKETING_CONSENT_SELECTOR = '[data-marketing-consent]'

/** How long a landing may take to settle (network idle) before the kit looks at it. */
export const TEST_SETTLE_TIMEOUT_MS = 5_000

/** The dispatcher's path segment — the sign-in screen and the return from the IAM. */
export const DISPATCHER_SEGMENT = '/dispatcher'

/** An open dialog (`RecordDialog` and every panel dialog). */
export const OPEN_DIALOG_SELECTOR = '[role="dialog"][data-state="open"]'

/** A dialog's close control. */
export const DIALOG_CLOSE_SELECTOR = '[data-slot="dialog-close"]'

/**
 * Polled in the page until the newest open dialog and its overlay have no running animation — the
 * entry animation done, so an outside click lands on the overlay rather than on a moving target.
 */
export const DIALOG_SETTLED_EXPRESSION = `(() => {
  const open = Array.from(document.querySelectorAll('${OPEN_DIALOG_SELECTOR}'));
  const dialog = open[open.length - 1];
  if (dialog == null) return false;
  const overlay = document.querySelector('[data-slot="dialog-overlay"][data-state="open"]');
  const running = [...dialog.getAnimations({ subtree: true }), ...(overlay != null ? overlay.getAnimations() : [])];
  return running.every(animation => animation.playState !== 'running');
})()`

/** The most console lines a page keeps. */
export const TEST_CONSOLE_LIMIT = 500

/** The most network lines a page keeps. */
export const TEST_NETWORK_LIMIT = 1000

/** The longest console line kept. */
export const TEST_CONSOLE_TEXT_MAX = 2000

/** Where artifacts go when `VIABLE_TEST_ARTIFACTS` is unset, relative to the cwd. */
export const TEST_ARTIFACTS_DEFAULT_DIR = '.viable/artifacts'

/** The sidecar beside the artifacts that maps each failed case to its files, and its shape version. */
export { TEST_ARTIFACTS_SIDECAR, TEST_ARTIFACTS_SIDECAR_VERSION } from '@owlmeans/viable-common'
