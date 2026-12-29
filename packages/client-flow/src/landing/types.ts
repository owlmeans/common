import type { FlowModel } from '@owlmeans/flow'
import type { SuspendedLanding } from '../types.js'

/**
 * A flow suspended across the platform's sign-in, and the landing it is resumed at.
 *
 * One record per application: `RESUME_FLOW` for the application at the root, `RESUME_FLOW:<base>`
 * for one its host serves under a base (`clientBaseOf(context).base()`). Every application of an
 * origin shares the storage, so a landing is written, read and discarded only under the record of
 * the application that runs this helper — another application's landing is never seen.
 */
export interface FlowLandingHelper {
  /**
   * Suspend a flow that is about to leave for the platform's own sign-in dispatcher, so whichever
   * sign-in method completes can send the person back to where they started instead of `HOME`.
   *
   * Driven by the flow model rather than a raw URL: `model.next()` is the flow's own answer to
   * "where does this step lead", so a caller never re-derives a destination the flow already knows,
   * and a flow whose current step offers no way forward (`next()` throws) suspends nothing rather
   * than persisting a landing that can never be reached. The persisted record is deliberately NOT a
   * serialized flow token — the destination step is always one this application can enter fresh (an
   * `initial`-marked screen reading its own `ref`/`kind` from the query), so nothing needs to
   * reconstruct the exact `FlowModel` instance on the other side of a sign-in redirect, and this
   * helper stays usable by any flow, not only one particular package's.
   *
   * Returns `false` when there is nowhere to persist this (no `FLOW_STATE` resource registered) or
   * nothing to suspend to (the current step has no forward transition, or its destination has no
   * `module`) — the caller falls back to its own default landing (ordinarily `HOME`).
   */
  suspendFlow: (model: FlowModel, opts: { expiresAt: number }) => Promise<boolean>
  /**
   * Suspend a landing whose destination is already known — an entrypoint alias, not a flow step —
   * into the same side-band record {@link suspendFlow} writes and {@link resumeSuspendedFlow} reads.
   * `params` (a screen with path parameters, `/records/:id`) and `query` travel with it, so a deep
   * address returns whole.
   *
   * For a caller that has no flow to derive a destination from: a sign-in control aimed at one
   * screen (`useLogin(target)` in `@owlmeans/client-auth`) parks that screen here and sends the person
   * to the dispatcher, whose ordinary post-sign-in landing then resumes on it. One record, one reader:
   * a landing parked this way and one parked by a flow are indistinguishable on the other side, and
   * the later write replaces the earlier one.
   *
   * Returns `false` when there is nowhere to persist this (no `FLOW_STATE` resource registered).
   */
  suspendLanding: (landing: SuspendedLanding, opts: { expiresAt: number }) => Promise<boolean>
  /**
   * Resolves once every landing whose suspending was asked for in this document is written, or has failed. A write
   * ends with the document that started it, so whoever is about to leave the page awaits this first — also for a
   * landing another caller started and did not wait for. Bounded: a storage that never answers holds nobody back.
   */
  settled: () => Promise<void>
  /**
   * Drop a suspended landing without acting on it — for a sign-in that ended before it signed anyone
   * in (a refused popup, a window the person closed), so the landing it parked cannot hijack the next,
   * unrelated sign-in. Safe to call when nothing is suspended or nowhere to keep it exists.
   */
  discardSuspendedLanding: () => Promise<void>
  /**
   * Read back a suspended landing, once. Delete-on-read: the record answers exactly one sign-in,
   * because a landing a stale browser tab left behind must never resurrect on somebody else's
   * sign-in later in the same session.
   *
   * `null` covers every reason there is nothing to resume: no resource, no record, or a record
   * whose window has closed — the caller's own default landing is exactly as safe an answer.
   * `params` is present only when the landing was suspended with some.
   */
  resumeSuspendedFlow: () => Promise<SuspendedLanding | null>
}
