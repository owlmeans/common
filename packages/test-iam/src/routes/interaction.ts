import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Interaction, InteractionResults } from 'oidc-provider'
import {
  IAM_MOCK_CANCEL_PARAM, IAM_MOCK_OIDC_PATH, IAM_MOCK_PERSONA_COOKIE, IAM_MOCK_PERSONA_PARAM,
} from '../consts.js'
import { PAGE_CSP } from '../consts.local.js'
import type { IamMockPersona } from '../types.js'
import { pageUtils } from '../utils/page.js'
import { requestUtils } from '../utils/request.js'
import type { InteractionRoutes, IamMockRouteDeps } from './types.js'

/**
 * The sign-in interaction. A persona named by `login_hint` (id or e-mail), else by the persona
 * cookie, signs in without a page; with neither, the person picks one from an accessible list. A
 * consent alone (an existing session meeting a new client) is approved for the session's persona.
 */
export const makeInteractionRoutes = (deps: IamMockRouteDeps): InteractionRoutes => {
  const authPath = `/${IAM_MOCK_OIDC_PATH}/auth`

  const html = (reply: FastifyReply, status: number, body: string): FastifyReply =>
    reply.code(status).header('content-type', 'text/html; charset=utf-8')
      .header('cache-control', 'no-store').header('content-security-policy', PAGE_CSP).send(body)

  /** The persona a request names: the hint first, then the cookie. */
  const namedOf = (hint: string | undefined, cookie: string | undefined): { ref: string, how: string } | null =>
    hint != null && hint !== '' ? { ref: hint, how: 'login_hint' }
      : cookie != null && cookie !== '' ? { ref: cookie, how: 'cookie' } : null

  const switching: InteractionRoutes['switching'] = (req, _res, next) => {
    const url = req.url ?? ''
    const path = url.split('?')[0]
    if (req.method !== 'GET' || path !== authPath) {
      next()
      return
    }
    const named = namedOf(
      requestUtils.queryOf(url).get('login_hint') ?? undefined, requestUtils.cookieOf(req.headers, IAM_MOCK_PERSONA_COOKIE)
    )
    const persona = named != null ? deps.directory.personas.get(named.ref) : null
    const provider = deps.provider()
    const sessionId = requestUtils.cookieOf(req.headers, provider.cookieName('session'))
    if (persona == null || sessionId == null) {
      next()
      return
    }
    void (async () => {
      const session = await provider.Session.find(sessionId)
      if (session?.accountId != null && session.accountId !== persona.id) {
        await session.destroy()
      }
    })().catch(() => undefined).finally(() => { next() })
  }

  const finish = async (
    req: FastifyRequest, reply: FastifyReply, result: InteractionResults
  ): Promise<FastifyReply> => {
    const to = await deps.provider().interactionResult(req.raw, reply.raw, result, { mergeWithLastSubmission: false })

    return reply.redirect(to, 303)
  }

  const signIn = async (
    req: FastifyRequest, reply: FastifyReply, details: Interaction, persona: IamMockPersona, how: string
  ): Promise<FastifyReply> => {
    const provider = deps.provider()
    const clientId = String(details.params.client_id ?? '')
    if (persona.disabled === true) {
      deps.events.record({ kind: 'refused', persona: persona.id, clientId, detail: 'disabled' })

      return await finish(req, reply, { error: 'access_denied', error_description: 'the persona is disabled' })
    }

    const current = details.session?.accountId
    if (current != null && current !== persona.id) {
      // Another persona's session: dropped here, or the provider would first ask to sign it out.
      const session = details.session?.cookie != null ? await provider.Session.find(details.session.cookie) : undefined
      await session?.destroy()
      delete details.session
      await details.save(Math.max(1, details.exp - Math.floor(Date.now() / 1000)))
    }

    const existing = current === persona.id && details.grantId != null ? await provider.Grant.find(details.grantId) : undefined
    const grant = existing ?? new provider.Grant({ accountId: persona.id, clientId })
    grant.addOIDCScope(String(details.params.scope ?? 'openid'))
    const missing = details.prompt.details.missingResourceScopes as Record<string, string[]> | undefined
    Object.entries(missing ?? {}).forEach(([indicator, scopes]) => { grant.addResourceScope(indicator, scopes.join(' ')) })
    const grantId = await grant.save()

    deps.events.record({ kind: 'sign-in', persona: persona.id, clientId, detail: how })

    return await finish(req, reply, { login: { accountId: persona.id }, consent: { grantId } })
  }

  const picker = (reply: FastifyReply, details: Interaction, notice?: string): FastifyReply => {
    const clientId = String(details.params.client_id ?? '')
    deps.events.record({ kind: 'picker', clientId, ...(notice != null ? { detail: notice } : {}) })

    return html(reply, 200, pageUtils.picker({
      uid: details.uid, client: clientId, personas: deps.directory.personas.list().filter(persona => persona.disabled !== true),
      ...(notice != null ? { notice } : {}),
    }))
  }

  const register: InteractionRoutes['register'] = server => {
    server.get<{ Params: { uid: string }, Querystring: Record<string, string | undefined> }>(
      '/interaction/:uid', async (req, reply) => {
        let details: Interaction
        try {
          details = await deps.provider().interactionDetails(req.raw, reply.raw)
        } catch {
          return html(reply, 400, pageUtils.message('Sign-in expired', 'This sign-in request is no longer valid. Start again from the application.'))
        }
        if (details.uid !== req.params.uid) {
          return html(reply, 400, pageUtils.message('Sign-in expired', 'This sign-in request is no longer valid. Start again from the application.'))
        }
        const clientId = String(details.params.client_id ?? '')

        if (req.query[IAM_MOCK_CANCEL_PARAM] != null) {
          deps.events.record({ kind: 'cancelled', clientId })

          return await finish(req, reply, { error: 'access_denied', error_description: 'the person cancelled the sign-in' })
        }

        const chosen = req.query[IAM_MOCK_PERSONA_PARAM]
        const named = chosen != null && chosen !== ''
          ? { ref: chosen, how: 'picker' }
          : namedOf(
            typeof details.params.login_hint === 'string' ? details.params.login_hint : undefined,
            requestUtils.cookieOf(req.headers, IAM_MOCK_PERSONA_COOKIE)
          )
        if (named != null) {
          const persona = deps.directory.personas.get(named.ref)

          return persona == null
            ? picker(reply, details, `No persona is called "${named.ref}". Choose one below.`)
            : await signIn(req, reply, details, persona, named.how)
        }

        const sessionPersona = details.session?.accountId != null ? deps.directory.personas.get(details.session.accountId) : null
        if (details.prompt.name === 'consent' && sessionPersona != null) {
          return await signIn(req, reply, details, sessionPersona, 'session')
        }

        return picker(reply, details)
      }
    )
  }

  return { switching, register }
}
