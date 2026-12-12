/**
 * What happens to a guarded screen no guard admits.
 *
 * The route renderer asks each of a screen's guards for a session through its client half
 * (`GuardService.authenticated`); when none answers one, the screen is refused here.
 */
export interface GuardRefusalHelper {
  /**
   * Claim the refusals of the subtree a component renders: the component answers a signed-out
   * visitor itself (a loading state, a landing parked, the sign-in) and the renderer stands down.
   * Called from the claiming component's effect — an effect of a descendant runs before the
   * renderer's own, so the claim is in place before any guard answers. Returns the release.
   */
  claim: () => () => void
  /** Whether a mounted component answers refusals. */
  claimed: () => boolean
  /**
   * Refuse the screen `alias`: unless a component claims it, the page is REPLACED with the
   * dispatcher (its path at the application's base) — replaced, so Back never returns to a screen
   * that would only refuse again. A context with no dispatcher, or no browser location, logs and
   * stays.
   */
  refuse: (alias: string) => Promise<void>
}
