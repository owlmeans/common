---
name: session
description: Agent-driven browser sessions of @owlmeans/test-ui — browserSessionHelper, snapshot refs, role and label addressing, bounded actions with deadlines, tabs, captures and the BrowserAct envelope.
metadata:
  purposes: test
  mentions: browserSessionHelper, createBrowserSessionHelper, BrowserSession, BrowserTarget, BrowserAction, BrowserSessionError, BROWSER_SESSION_LIMITS, BROWSER_SESSION_BOUNDS, uploadRoot
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/test-ui — browser sessions

A browser session drives one page the way an accessibility-snapshot agent does: every action answers
with the page's snapshot, an element is addressed by a snapshot ref, by role and name, or by label,
every wait has a deadline and every output is bounded. The slot's browser commands
(`SlotShellCommand.BrowserOpen` / `BrowserAct` / `BrowserClose`, `@owlmeans/viable-common`) and the
local test adapters run on it; a spec may hold one directly.

## Opening sessions

`browserSessionHelper` is the process's helper; `createBrowserSessionHelper({ limits?, browser?,
launch?, artifactsDir?, uploadRoot? })` builds another (`uploadRoot`: the folder every session's
`upload` chooses files from unless the session names its own; none by default). The limits are `BROWSER_SESSION_LIMITS` of
`@owlmeans/viable-common` — two sessions at once, closed after 5 minutes idle or 30 minutes in all,
one wait at most 30 s — and they count **per helper instance**: every executor of one process shares
one helper, or the two-session limit stops meaning anything. A third `open` throws a
`BrowserSessionError` naming the open sessions.

`open(options)` makes a fresh context of the shared browser (`browserHelper.launchBrowser(launch)`)
with the fixed `BROWSER_SESSION_DEFAULTS` — 1280×800, `en-US`, `UTC`, light, reduced motion — so runs
compare. Options:

| Option | Meaning |
|---|---|
| `id` | default `bs-<8 hex>`; an id already open is refused |
| `baseUrl` | relative URLs resolve against it |
| `url` | opened at once; a failed first navigation closes the session and `open` throws |
| `viewport`, `locale`, `timezoneId`, `colorScheme` | override the defaults |
| `touch` | a coarse-pointer touch screen (`hasTouch` + `isMobile`) |
| `snapshots` | actions answer with the page's snapshot (default `true`) |
| `artifactsDir` | default `<tmp>/owlmeans-browser/<id>` (screenshots) |
| `uploadRoot` | the folder `upload` chooses files from; default the helper's, else none — `upload` is then refused |
| `bounds` | `Partial<BrowserSessionBounds>` over `BROWSER_SESSION_BOUNDS` |
| `prepare(context)` | in-process only: init scripts, routes, storage, a persona's sign-in cookie — before the page opens |

## Addressing an element

A `BrowserTarget` names exactly one of:

- `ref` — from the LATEST snapshot (`e5`; `f1e3` inside a frame), resolved with Playwright's
  `getByRef`. A ref that is gone does not come back: the error says to take a new snapshot.
- `role` (an ARIA role) narrowed by `name` (its accessible name).
- `label` — a form control by the text of its label.

`exact` matches the whole text case-sensitively (default: a case-insensitive part); `within` looks
only inside another target (a dialog, a form; at most 3 levels, ignored by a `ref`); `element` is what
the caller means, used in messages. Markup keys — `selector`, `css`, `xpath`, `class`, `className`,
`testId`, `nth` — are refused with an explanation, never interpreted.

A target matching several elements is refused (use a ref, an exact name or `within`). When nothing
matches and the page has elements of that role without an accessible name, the error names them as
an **app gap** — never work around a missing accessible name with markup.

## Snapshots

`snapshot({ target?, depth? })` and every action's answer carry a `BrowserSnapshot`: `url`, `title`,
the AI-mode aria snapshot (`ariaSnapshot({ mode: 'ai' })`, YAML with `[ref=eN]` marks), `truncated`,
`chars` (the full length) and `unnamed` — interactive elements of the named roles
(`BROWSER_NAMED_ROLES`: button, link, textbox, checkbox, combobox, tab, …) that have no accessible
name, at most `unnamedEntries`. A snapshot longer than `snapshotChars` (24 000) is cut at a line and
ends with the truncation mark and the hint to snapshot a part (`target`) or fewer levels (`depth`).

## Actions

| Action | Arguments |
|---|---|
| `navigate(url)` | absolute `http(s)`/`about:` or relative to `baseUrl`; waits for `domcontentloaded`, answers the document's `status` |
| `back()` | the previous history entry |
| `click(target, { double? })` | |
| `type(target, text, { submit?, slowly? })` | replaces the text; `slowly` types key by key; `submit` presses Enter |
| `fillForm(fields)` | `{ target, value }` in order — text fills, a boolean checks, a list selects; stops at the first failing field and names its index |
| `select(target, values)` | options by value or label |
| `check(target, checked = true)` | checkbox, radio or switch |
| `press(key, target?)` | `Enter`, `Escape`, `Control+A`; on the focused element without a target |
| `hover(target)` | |
| `upload(target, files)` | files for a file control, as a person picks them in the file dialog: `target` is the file input (or its label, visible or not) — set directly — or the control that opens the dialog (an "Attach" button), pressed and the dialog answered; one that opens none says so. `files` (1–20) are paths inside the session's `uploadRoot`, relative to it; a path that leaves it (`..`, an absolute path elsewhere, a link out) is refused, and no message names the folder's place on the machine |
| `waitFor({ text?, textGone?, target?, targetGone?, timeMs? })` | at least one condition, all within one deadline |

Every action answers a `BrowserActionResult` — `ok`, `url`, an actionable `error` when `ok` is false,
`status` (navigate), `snapshot`, `newConsoleErrors` and `newFailedRequests` since the action started,
`newTabs` and `tabs` when tabs are involved — and **never throws**. `snapshot`, `evaluate` and
`screenshot` throw a `BrowserSessionError` instead. Calls run one at a time; the idle clock stops
while one runs.

`evaluate(expression, { timeMs? })` belongs to the code holding the session: an expression, or a
function's source called without arguments, answered as JSON cut to `evaluateBytes`. It is not an
envelope action — a caller over the wire acts as a person does.

## Deadlines and bounds

`BROWSER_SESSION_BOUNDS`: `actionMs` 10 s (an action's wait for its element and for itself),
`snapshotMs` 10 s, `evaluateMs` 5 s, each capped by the limits' `waitMs`; `waitFor` defaults to
`actionMs` and stops at `waitMs`. An action plus the snapshot after it fits the executor's `BrowserAct`
deadline (45 s). Errors are one sentence cut to `textBytes`, never a Playwright call log; a timeout
adds the hint that the element may be hidden, disabled or covered.

## Tabs

A tab the page opens becomes the session's page — captured too — until it closes; then the newest tab
left is. The last tab closing ends the session (`gone`); a background tab's crash drops only that tab,
the session page's crash ends the session. `click` and `press` wait up to `TAB_GRACE_MS` (250 ms) for
a tab they may have opened, since a link's new tab is created a moment after the click returns. A
control that closes its own tab (`window.close()`) is the action's effect, not its failure.

## Captures and screenshots

`console({ level?, limit? })` and `network({ urlPattern?, failedOnly?, includeStatic?, limit? })`
answer a `BrowserCaptureList` — the newest matching `entries` (at most `listLimit`, 50), `more` older
matches and `dropped` buffer evictions. Console levels run `error` → `warning` → `info` → `debug`
(the filter keeps its level and the more severe; default `info`); uncaught page errors are entries of
kind `pageerror`. The network list leaves out images, styles, fonts, scripts and media unless asked or
failed. Both still answer after the session closed.

`screenshot({ target?, fullPage?, name? })` writes `NNN-<name>.png` under the session's artifacts
folder (animations disabled, caret hidden) and answers `{ path, bytes }`.

## Closing

`close()` is idempotent; `whenClosed()` resolves the `BrowserCloseReason` — `closed`, `idle`,
`total` or `gone`. An action on a closed session answers `ok: false` saying why and to open a new
one. The helper keeps the 16 newest closed sessions answerable (the reason, console and network);
`closeAll()` closes every open one.

## The envelope

`helper.act({ session, action, args })` runs one `BrowserAction` (`navigate`, `back`, `snapshot`,
`click`, `type`, `fillForm`, `select`, `check`, `press`, `hover`, `waitFor`, `screenshot`, `console`,
`network`, `close`, `upload` — `args.files` a path or a list of them) and answers a `BrowserAnswer` — `{ session, ok, result?, error? }`, the wire types
`BrowserActArgs` / `BrowserAnswer` of `@owlmeans/viable-common`. It never throws: a missing session,
a malformed argument (`click: args.target must be a target ({ ref }, { role, name? } or { label })`)
or an unknown action (the error lists the set) is `ok: false`.
