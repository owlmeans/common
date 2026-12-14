# @owlmeans/test-ui

Playwright-as-a-library helpers for **bun-test**-driven component acceptance tests of OwlMeans UI packages (`web-panel`, `web-client`, `client-panel`, `client-wl`, `web-flow`, `web-wl`, `client`, `client-i18n`).

These are **not** end-to-end UI tests — they exercise individual components in a real browser, the same way unit tests in other categories exercise individual services. The runner is `bun test` (not `bun x playwright test`), keeping the test toolchain consistent across all four categories.

## Installation

```bash
bun add -d @owlmeans/test-ui@^0.2.8-rc.0
```

`react` and `react-dom` are peer dependencies; the Chromium binary is installed once (see One-time setup).

## Exports

- `browserHelper.launchBrowser(opts?)` — return the shared chromium instance for this `bun test` process. Idempotent.
- `browserHelper.closeBrowser()` — tear it down. Call from `afterAll`.
- `browserHelper.withPage(fn)` — convenience: lease a fresh context+page for the duration of `fn`, then dispose the context.
- `mountComponent({ url, component?, props?, consentGeo? })` — opens a fresh context, navigates to a harness URL with the component / props encoded, returns `{ page, close }` so the spec can assert against `page.locator(...)` and dispose the context when done. `consentGeo` pins where the visitor is before the first navigation.
- `consentGeoTestHelper.mockConsentGeo(pageOrContext, geo)` / `.traceCalls(page)` — answer the page's same-origin `/cdn-cgi/trace` from an init script (`'US'`, or `{ country?, fail?, delayMs?, gpc? }`), so a consent test does not depend on the runner's own country; count the trace requests.
- `makePageHelper(page)` — drives one page of an OwlMeans app: `.acceptConsent(opts?)`, `.answerMarketingConsent(opts?)`, `.loginViaDispatcher(baseUrl, token, opts?)`, `.loginViaSupervisorForm(opts)`, `.loginViaEmailForm(opts)`, `.routeEmailWaiver(waiver, opts?)`, `.saveScreenshot(dir, name)`.
- `makeEmailTechClient({ apiUrl, privateKey, credentialId?, path? })` — the developer routes of `@owlmeans/auth-email`, signed as a trusted record: `.waiver()` (a captcha/throttle waiver) and `.rewritePin(challenge, pin?)` (the PIN now valid for a mailed challenge; 6 random digits by default).
- `supervisorAuthHelper` — bearers without a browser: `.pregenerateAuthToken(opts)` (signed offline) and `.authenticateViaSupervisorApi(opts)` (the live supervisor flow over the API).
- `browserSessionHelper` / `createBrowserSessionHelper({ limits?, browser?, launch?, artifactsDir?, uploadRoot? })` — agent-driven browser sessions within `BROWSER_SESSION_LIMITS` of `@owlmeans/viable-common` (two at once, closed after 5 minutes idle or 30 minutes in all, waits ≤ 30 s): `.open({ baseUrl?, url?, viewport?, locale?, timezoneId?, bounds?, prepare?, uploadRoot? })` → a `BrowserSession` on a fixed 1280×800 `en-US`/`UTC` reduced-motion context, whose actions (`navigate`, `back`, `click`, `type`, `fillForm`, `select`, `check`, `press`, `hover`, `waitFor`, `upload` — files named inside the session's `uploadRoot`, set on the file input, its label or through the file dialog the target opens) address elements by snapshot ref, role and name, or label — never CSS — and answer with a bounded AI-mode aria snapshot (`[ref=eN]`, unnamed interactive elements listed); `snapshot`, `screenshot` (a PNG file, path returned), `console` and `network` (bounded lists), `close`; a tab the page opens becomes the session's page (`newTabs`/`tabs` in the action's result) until it closes. `.act({ session, action, args })` answers the `BrowserAct` envelope as a `BrowserAnswer`; `evaluate` (bounded) is the session holder's own, not an envelope action.
- `Browser`, `BrowserContext`, `Page`, `Locator` — re-exports of the Playwright types so consumers don't need a direct `playwright` import.

## Spec shape

```ts
import { afterAll, describe, expect, test } from 'bun:test'
import { browserHelper, mountComponent } from '@owlmeans/test-ui'

afterAll(async () => { await browserHelper.closeBrowser() })

describe('LoginForm — acceptance', () => {
  test('renders the heading from the SKILL example', async () => {
    const { page, close } = await mountComponent({
      url: 'http://localhost:5173/',
      component: 'LoginForm',
      props: { redirect: '/' },
    })
    try {
      expect(await page.locator('h1').textContent()).toBe('Sign in')
    } finally {
      await close()
    }
  })
})
```

## E-mail sign-in in an e2e suite

`loginViaEmailForm` drives the real e-mail card of `@owlmeans/web-auth-email` end to end, reading
every mailed challenge from the network and asking `rewritePin` for the PIN to type — no mailbox:

```ts
import { makeEmailTechClient, makePageHelper } from '@owlmeans/test-ui'

const tech = makeEmailTechClient({ apiUrl: 'https://app.example/api', privateKey: process.env.SHARED_PK! })
const result = await makePageHelper(page).loginViaEmailForm({
  baseUrl: 'https://app.example',
  email: 'person@example.test',
  waiver: await tech.waiver(),          // sent only on `/auth/email/` requests
  rewritePin: challenge => tech.rewritePin(challenge),
  // password: '…',                     // try a password first; an unknown device finishes with a PIN
  // offer: { password: '…' },          // set the offered password instead of "Not now"
  expectPath: '/projects',
})
// result: { mode, device, pins, offer, marketingConsent }
```

`credentialId` defaults to the key's own address (`ed25519:<address>`), which is how OwlMeans
deployments name their trusted records. The tech routes exist only where the deployment enabled
them for that record.

## Component harness

`harness/index.html` is a starter page (`<div id="root"></div>` + a `<script type="module" src="/mount.tsx"></script>`). Each consuming UI package serves it via Vite (or any bundler) inside a `beforeAll` hook, registers the components under test from a per-package `mount.tsx` that reads `?component=` and `?props=` from the URL, then mounts via `createRoot(...).render(...)`.

The wiring is per-package because the React/MUI/router providers each package needs differ; see the `testing-ui` skill for the recommended layout.

## One-time setup

```sh
bunx playwright install chromium
```

This downloads the Chromium binary used by the `playwright` library. CI installs it as a workflow step.

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.8-rc.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
