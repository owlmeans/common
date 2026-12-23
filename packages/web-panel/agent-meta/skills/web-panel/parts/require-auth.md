---
name: require-auth
description: Keeping signed-in UI off the page until a session is confirmed — RequireAuth (loading, then a replaced redirect to the dispatcher with an optional parked landing — a screen alias, or the whole location with path parameters and query), where it goes and never goes, and the PanelLoading status region.
metadata:
  purposes: auth, feedback
  mentions: RequireAuth, RequireAuthLanding, PanelLoading, requireAuthOf, data-require-auth, data-panel-loading, DISPATCHER, suspendLanding
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# RequireAuth and PanelLoading — signed-in UI only for a signed-in person

`RequireAuth` renders its `children` only once a session is confirmed. Wrap exactly what needs a
session — an application's signed-in layout, a guarded screen without a layout — and nothing else.

```tsx
import { PanelLoading, RequireAuth } from '@owlmeans/web-panel'

export const SignedInLayout: FC<PropsWithChildren> = ({ children }) =>
  <RequireAuth fallback={<PanelLoading page />} target={web.dashboard.alias}>
    <NavLayout nav={nav} title="App">{children}</NavLayout>
  </RequireAuth>
```

## What it does

| Visitor | What renders | What happens |
|---|---|---|
| A token already in memory (`context.auth().token`) | `children`, at once | Nothing — a remount or an in-app navigation never shows a loading frame |
| A token only in storage | `fallback`, then `children` | One `authenticated()` read |
| No session (or the stored one cannot be read) | `fallback`, until the page is gone | `landing` (or else `target`), when given, is parked for after sign-in (`flowLandingOf(ctx).suspendLanding`, the record a sign-in aimed at a screen parks); then the page is REPLACED with the dispatcher (`clientBaseOf(ctx).href(dispatcher.path())`, the address `useLogin` renders) |

- **Nothing guarded mounts for a signed-out visitor.** The layout, its header, its feeds and every
  guarded call stay unmounted, so no 401 burst precedes the redirect.
- **Replaced, not pushed.** Back from the sign-in returns to the page before, never to a page that
  would only send the visitor on again. (`nav.go` cannot do this for the dispatcher: its route is not
  local, and a non-local navigation ignores `replace`.)
- **It never starts a sign-in.** The dispatcher is the sign-in control, in an ordinary tab and in a
  framed application alike; a sign-in started from an effect has no gesture and its window is blocked
  (`login-plugins`).
- **`landing`** — `RequireAuthLanding` `{ entrypoint, params?, query? }` — is the whole place to return
  to: the screen, its path parameters and its query (`/records/:id?tab=notes` → `{ entrypoint, params:
  { id }, query: { tab } }`). It wins over `target` when both are given; a host that can name only some
  addresses passes both.
- **`target`** is a bare entrypoint alias, parked with no params and no query — for a screen whose
  address has no parameters. Omit both for the dispatcher's ordinary landing.
- **A failed park never blocks the sign-in.** A write that throws is logged (`log.error`, *Could not park
  the screen to land on after sign-in*) and the visitor still goes to the dispatcher; a landing the app
  cannot open is dropped after sign-in by `continueLogin` (`client-auth`), never fatal.
- **`fallback`** defaults to `<PanelLoading page />`. It is wrapped in `<div data-require-auth="checking|leaving"
  class="contents">`, which takes no layout box — tests and tools look for `[data-require-auth]`.
- **Presentation, not enforcement.** The server refuses whatever passes here; `RequireAuth` only keeps
  a signed-out visitor from seeing what they could not use.

## Where it goes — and where it never goes

- Around the signed-in layout(s) of the app — one wrapper per layout, outermost, so the hosts and
  feeds inside it mount only for a signed-in person. An app whose every screen needs a session wraps
  its one layout.
- **Never** around the dispatcher, the surrogate window, the sign-in screens, legal pages, consent or
  OAuth screens, or guest screens. Those are where a signed-out visitor is supposed to be; wrapped,
  they would send the visitor away from the very screen that signs them in.
- A route's declared `guards` refuse a signed-out visitor only AFTER the screen has rendered (the route
  renderer then replaces the page with the dispatcher — `client`'s *Guards*), so a declaration alone
  keeps nothing off the page — the wrapper does. `RequireAuth` claims the renderer's refusal while
  mounted (`guardRefusalOf(ctx).claim()`), so the two never race: the landing is parked before the page
  is replaced.

`requireAuthOf(ctx)` is the helper behind it (`holdsSession`, `confirm`, `toSignIn(target?)` — an alias
or a `RequireAuthLanding`), for a host that needs the same decision outside React.

## PanelLoading

A neutral loading state: `role="status"`, `aria-live="polite"`, `data-panel-loading`. The status region
is there from the first paint; the spinner (`data-panel-loading-spinner`, `Loader2`, `motion-safe:animate-spin`)
appears only after `delay` (300 ms by default), so a fast answer never flashes one. `label` is the
screen-reader text — English ("Loading…") unless the app passes its translation; `page` fills the
viewport (`min-h-dvh`). An app with its own loading vocabulary passes that as `RequireAuth`'s
`fallback` instead.
