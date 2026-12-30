import { useCallback, useState, type CSSProperties, type FC, type ReactNode } from 'react'
import { useContext } from '@owlmeans/client'
import type { CommonConfig } from '@owlmeans/config'
import type { LoginContext, LoginMethod, LoginScreenProps, LoginService } from './types.js'
import type { TermsSentencePart } from './terms/types.js'
import { LOGIN_SERVICE } from './consts.js'
import { loginMethodsHelper } from './methods.js'
import { loginTermsHelper } from './terms.js'
import { resolveCredit } from './credit.js'
import { box, page } from './consts.local.js'
import { loginFailureHelper } from './failure.js'
import { LoginFailureView } from './failure-view.js'
import type { LoginFailure } from './failure/types.js'

const renderParts = (parts: TermsSentencePart[]): ReactNode =>
  parts.map((part, index) => part.href != null
    ? <a key={index} href={part.href} target="_blank" rel="noreferrer noopener">{part.text}</a>
    : <span key={index}>{part.text}</span>)

const button = (emphasis?: string): CSSProperties => ({
  display: 'block', width: '100%', marginTop: '.5rem', padding: '.625rem 1rem',
  fontSize: '1rem', cursor: 'pointer', borderRadius: '.375rem',
  border: '1px solid currentColor',
  ...(emphasis === 'primary' ? { fontWeight: 600 } : {}),
})

/**
 * The sign-in screen every application gets, whether or not it registered a styled one.
 *
 * It exists because a relying party must render SOMETHING rather than start a flow on its own, and
 * a relying party may not depend on a UI family. So this is deliberately plain: raw elements and
 * inline styles, no Tailwind class that a consumer's stylesheet would have to scan for, no shadcn
 * primitive a consumer would have to vendor. An application that registers a real screen through
 * `login().registerScreen(...)` never sees it.
 *
 * Because it is the floor rather than the design, it still has to be correct: it offers the same
 * methods, enforces the same terms confirmation, centres the same way, and renders the same
 * credit line.
 */
export const FallbackLoginScreen: FC<LoginScreenProps> = props => {
  const context = useContext() as unknown as LoginContext
  const t = props.translate ?? ((_key: string, defaultValue: string) => defaultValue)
  const cfg = props.config ?? (context.cfg as CommonConfig).security?.auth?.login
  const brand = (context.cfg as CommonConfig).brand

  const login = context.service<LoginService>(LOGIN_SERVICE)
  const env = login.env()
  const resolved = loginTermsHelper.resolveTerms(props.terms ?? cfg?.terms)
  const credit = resolveCredit(cfg?.credit, brand, context.cfg.service)
  const resolveLabel = loginTermsHelper.termsLabelResolver(t, props.locale)
  const deferred = loginTermsHelper.termsDeferred(context)

  const [accepted, setAccepted] = useState(() => loginTermsHelper.termsAccepted(resolved))
  const [attempted, setAttempted] = useState(false)
  // A start that rejected — phrased, never the raw message; the method buttons are the retry.
  const [failure, setFailure] = useState<LoginFailure | null>(null)

  const all = login.methods({ context, env })
  const methods = typeof props.methods === 'function'
    ? props.methods(all)
    : props.methods ?? all
  const primary = loginMethodsHelper.primaryLoginMethod(methods)

  const blocked = resolved != null && resolved.required && !deferred && !accepted

  const select = useCallback((method: LoginMethod) => {
    if (blocked) {
      setAttempted(true)
      return
    }
    setFailure(null)
    void method.start({ context, env }).catch((error: unknown) => {
      setFailure(loginFailureHelper.failureOf(error))
    })
  }, [blocked, context, env])

  const onAccept = useCallback((value: boolean) => {
    setAccepted(value)
    setAttempted(false)
    loginTermsHelper.acceptTerms(resolved, value)
  }, [resolved])

  return <div data-login-screen style={page}><div style={box}>
    <h1 style={{ fontSize: '1.25rem', marginBottom: '.25rem' }}>
      {props.title ?? t('login.title', 'Sign in')}
    </h1>
    <p style={{ opacity: .75, marginTop: 0 }}>
      {props.subtitle ?? t('login.subtitle', 'Choose how you would like to continue.')}
    </p>

    {methods.length < 1
      ? <p role="status">{t('login.empty', 'No sign-in method is configured for this application.')}</p>
      : methods.map(method => <button
        key={method.id} type="button" data-login-method={method.id}
        // `aria-disabled`, never `disabled`: a disabled button swallows the click, so a user who
        // has not confirmed the terms would press it and be told nothing at all.
        aria-disabled={blocked} data-blocked={blocked ? 'true' : undefined}
        style={{ ...button(method.emphasis), opacity: blocked ? .6 : 1 }}
        autoFocus={method.id === primary?.id}
        onClick={() => select(method)}
      >
        {method.label ?? t(`login.method.${method.i18nKey ?? method.id}`, method.id)}
      </button>)}

    {/* When a registered, bound step confirms the terms instead, this screen shows neither the
        checkbox nor its "last updated" line — that document is agreed to over there, and this
        screen is never `blocked` on it. The privacy notice below still renders either way: it was
        never inside the consented label, so deferring the checkbox does not touch it. */}
    {resolved != null && !deferred && <p style={{ marginTop: '1rem', fontSize: '.875rem' }}>
      {/* The ONLY place `data-login-terms` appears — never duplicated onto a second control. */}
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', cursor: 'pointer' }}>
        <input
          type="checkbox" checked={accepted} data-login-terms
          // One size, whatever the sentence beside it takes: a flex item shrinks unless told not to.
          style={{ width: '1rem', height: '1rem', minWidth: '1rem', flexShrink: 0, margin: '.125rem 0 0' }}
          onChange={event => onAccept(event.target.checked)}
        />
        <span>
          {renderParts(loginTermsHelper.termsSentence(
            t('login.terms.accept', 'I have read and agree to the {{documents}}.'),
            resolved, props.locale, resolveLabel
          ))}
        </span>
      </label>
    </p>}

    {resolved?.revisedAt != null && !deferred && <p data-login-revised style={{ fontSize: '.75rem', opacity: .7 }}>
      {t('login.terms.revised', 'Last updated: {{date}}').split('{{date}}').join(resolved.revisedAt)}
    </p>}

    {/* Outside the checkbox's label: a privacy disclosure is not something it consents to. */}
    {resolved != null && <p data-login-privacy style={{ fontSize: '.875rem' }}>
      {renderParts(loginTermsHelper.termsSentence(
        t('login.terms.notice', 'How we handle your personal data: {{notices}}.'),
        resolved, props.locale, resolveLabel
      ))}
    </p>}

    {attempted && blocked && resolved != null && <p role="alert" style={{ color: '#b00', fontSize: '.875rem' }}>
      {renderParts(loginTermsHelper.termsSentence(
        t('login.terms.required', 'Please confirm the {{documents}} to continue.'),
        resolved, props.locale, resolveLabel
      ))}
    </p>}

    {failure != null && <LoginFailureView
      failure={failure} translate={t} style={{ padding: 0, marginTop: '1rem', color: '#b00', fontSize: '.875rem' }}
    />}

    {props.footer ?? <p style={{ marginTop: '2rem', fontSize: '.75rem', opacity: .7 }}>
      {credit.poweredBy && <span>{t('login.credit.powered', 'Powered by OwlMeans')}</span>}
      {credit.poweredBy && credit.line != null && ' · '}
      {credit.line}
    </p>}
  </div></div>
}
