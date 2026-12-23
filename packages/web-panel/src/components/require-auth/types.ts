import type { PropsWithChildren, ReactNode } from 'react'

export interface RequireAuthProps extends PropsWithChildren {
  /**
   * What renders in place of `children` while the session is being confirmed, and while the
   * browser leaves for sign-in. Defaults to a full-page `PanelLoading`.
   */
  fallback?: ReactNode
  /**
   * The entrypoint alias to land on once sign-in completes — a screen without path parameters.
   * Parked before the browser leaves, with the same record a sign-in aimed at a screen parks
   * (`LoginRequest.target`), so the dispatcher's ordinary landing ends on it. Without it (and
   * without {@link landing}), the landing is the ordinary one.
   */
  target?: string
  /**
   * The whole place to land on once sign-in completes — a screen, its path parameters and its
   * query — parked the same way. Preferred over {@link target} when both are given, so a deep
   * address (`/records/:id?tab=notes`) returns whole while `target` stays the alias an older line
   * understands.
   */
  landing?: RequireAuthLanding
}

/** A screen to land on after sign-in, with what its address carries. */
export interface RequireAuthLanding {
  /** The screen's entrypoint alias. */
  entrypoint: string
  /** Its path parameters (`/records/:id` → `{ id }`) — absent for a screen without any. */
  params?: Record<string, string>
  /** Its query — absent for none. */
  query?: Record<string, string>
}

/** Where a `RequireAuth` stands: still asking, signed in, or on its way to sign-in. */
export type RequireAuthState = 'checking' | 'granted' | 'leaving'

export interface RequireAuthHelper {
  /**
   * Whether this document already holds a session, answered without awaiting anything — read off
   * the auth service's in-memory token, which every `authenticated()` call fills. A session not yet
   * read from storage answers `false`.
   */
  holdsSession: () => boolean
  /**
   * Whether a session exists, reading the stored token when memory holds none. A storage failure is
   * reported and answers `false`: a visitor whose session cannot be read is not signed in.
   */
  confirm: () => Promise<boolean>
  /**
   * Send this document to sign-in: park `target` when one is given — an alias, or a whole
   * {@link RequireAuthLanding} — then REPLACE the page with the dispatcher — replaced, so Back does
   * not return to a page that would only send the visitor on again. A park that fails is logged as
   * an error and never holds the visitor back: they still leave for sign-in, to the ordinary
   * landing. Never starts a sign-in itself: the dispatcher is the sign-in control, and a sign-in
   * started without a gesture is blocked wherever it needs a window.
   */
  toSignIn: (target?: string | RequireAuthLanding) => Promise<void>
}
