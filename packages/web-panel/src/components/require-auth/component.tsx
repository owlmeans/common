import { useEffect, useState, type FC } from 'react'
import type { AuthServiceAppend } from '@owlmeans/client-auth'
import type { ClientContext } from '@owlmeans/client'
import { guardRefusalOf, useContext } from '@owlmeans/client'
import { PanelLoading } from '../loading/component.js'
import { requireAuthOf } from './helper.js'
import { REQUIRE_AUTH_ATTRIBUTE } from './consts.js'
import type { RequireAuthProps, RequireAuthState } from './types.js'

/**
 * Renders `children` only for a signed-in person.
 *
 * Wrap what requires a session — an application's signed-in layout, a guarded screen — and nothing
 * else: the dispatcher, the sign-in screens, legal pages and guest screens stay outside it, so they
 * never show its loading state.
 *
 * - Already signed in (a token in memory): `children` at once, with no loading frame — a remount
 *   or an in-app navigation never flashes.
 * - Otherwise `fallback` (a full-page loading state by default) while the stored session is read;
 *   then `children` when there is one.
 * - No session: `fallback` stays while the page is replaced with the dispatcher, after parking
 *   `landing` (else `target`) to land on once signed in. Nothing guarded is ever painted for a
 *   signed-out visitor, and nothing guarded mounts — so no guarded call is made without a session.
 *
 * Presentation, not enforcement: the server refuses whatever this lets through.
 */
export const RequireAuth: FC<RequireAuthProps> = ({ children, fallback, target, landing }) => {
  const context = useContext() as unknown as ClientContext & AuthServiceAppend
  const gate = requireAuthOf(context)
  const [state, setState] = useState<RequireAuthState>(() => gate.holdsSession() ? 'granted' : 'checking')

  // This gate answers a signed-out visitor itself — it parks the landing before it leaves — so the
  // route renderer above, whose guards refuse the same visitor, stands down while it is mounted.
  useEffect(() => guardRefusalOf(context).claim(), [])

  useEffect(() => {
    if (state !== 'checking') {
      return
    }
    let canceled = false
    void gate.confirm().then(async signedIn => {
      if (canceled) {
        return
      }
      if (signedIn) {
        setState('granted')

        return
      }
      setState('leaving')
      await gate.toSignIn(landing ?? target)
    })

    return () => { canceled = true }
  }, [])

  if (state === 'granted') {
    return <>{children}</>
  }

  return <div {...{ [REQUIRE_AUTH_ATTRIBUTE]: state }} className="contents">
    {fallback ?? <PanelLoading page />}
  </div>
}
