import { DISPATCHER } from '@owlmeans/auth'
import type { AuthServiceAppend } from '@owlmeans/client-auth'
import { LOGIN_TARGET_TTL } from '@owlmeans/client-auth/login'
import { clientBaseOf } from '@owlmeans/client'
import type { ClientContext } from '@owlmeans/client'
import type { ClientEntrypoint } from '@owlmeans/client-entrypoint'
import { flowLandingOf } from '@owlmeans/client-flow'
import { memoHelper } from '@owlmeans/context'
import { logger } from '@owlmeans/log'
import type { RequireAuthHelper, RequireAuthLanding } from './types.js'

const log = logger('web-panel:require-auth')

export const makeRequireAuthHelper = (context: ClientContext & AuthServiceAppend): RequireAuthHelper => {
  const holdsSession: RequireAuthHelper['holdsSession'] = () => {
    const token = context.auth().token

    return token != null && token !== ''
  }

  const confirm: RequireAuthHelper['confirm'] = async () => {
    try {
      const token = await context.auth().authenticated()

      return token != null && token !== ''
    } catch (error) {
      log.warn('The stored session could not be read — treated as signed out', error)

      return false
    }
  }

  const park = async (landing: RequireAuthLanding): Promise<void> => {
    try {
      await flowLandingOf(context).suspendLanding({
        entrypoint: landing.entrypoint,
        ...(landing.params != null ? { params: { ...landing.params } } : {}),
        query: { ...landing.query },
      }, { expiresAt: Date.now() + LOGIN_TARGET_TTL })
    } catch (error) {
      // Signing in matters more than where it lands: the ordinary landing still applies. An error,
      // not a warning — the visitor loses the screen they asked for.
      log.error('Could not park the screen to land on after sign-in', { target: landing.entrypoint, error })
    }
  }

  const toSignIn: RequireAuthHelper['toSignIn'] = async target => {
    const landing = typeof target === 'string' ? { entrypoint: target } : target
    if (landing != null && landing.entrypoint !== '') {
      await park(landing)
    }
    // The dispatcher's path as declared at the root, with the application's base in front — the
    // address `useLogin` renders. It leaves the router, so it carries the base itself.
    const dispatcher = context.entrypoint<ClientEntrypoint>(DISPATCHER)
    window.location.replace(clientBaseOf(context).href(dispatcher.path()))
  }

  return { holdsSession, confirm, toSignIn }
}

/** The session gate of a context — one per context. */
export const requireAuthOf = memoHelper.oncePer(makeRequireAuthHelper)
