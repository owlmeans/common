import { IAM_MOCK_CANCEL_PARAM, IAM_MOCK_PERSONA_PARAM } from '../consts.js'
import { PAGE_STYLE } from '../consts.local.js'
import type { PageUtils } from './page/types.js'

export const createPageUtils = (): PageUtils => {
  const escape = (text: string): string => text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')

  const document = (title: string, body: string): string => '<!DOCTYPE html>'
    + '<html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">'
    + `<title>${escape(title)}</title><style>${PAGE_STYLE}</style></head>`
    + `<body><main>${body}</main></body></html>`

  const picker: PageUtils['picker'] = input => {
    const items = input.personas.map((persona, index) => {
      const described = `persona-${index}-email`

      return '<li>'
        + `<button class="persona" type="submit" name="${IAM_MOCK_PERSONA_PARAM}" value="${escape(persona.id)}"`
        + ` aria-describedby="${described}">${escape(persona.label)}</button>`
        + `<span class="email" id="${described}">${escape(persona.email)}</span>`
        + '</li>'
    }).join('')

    return document('Choose a persona', '<h1>Choose a persona</h1>'
      + `<p>Signing in to <strong>${escape(input.client)}</strong>.</p>`
      + (input.notice != null ? `<p role="alert">${escape(input.notice)}</p>` : '')
      + `<form method="get" action="/interaction/${encodeURIComponent(input.uid)}" aria-label="Personas">`
      + `<ul>${items}</ul>`
      + `<button type="submit" name="${IAM_MOCK_CANCEL_PARAM}" value="1">Cancel</button>`
      + '</form>')
  }

  const message: PageUtils['message'] = (title, text) =>
    document(title, `<h1>${escape(title)}</h1><p>${escape(text)}</p>`)

  const logout: PageUtils['logout'] = (form, host) =>
    document('Sign out', `<h1>Sign out of ${escape(host)}?</h1>${form}`
      + '<button autofocus type="submit" form="op.logoutForm" value="yes" name="logout">Sign out</button> '
      + '<button type="submit" form="op.logoutForm">Stay signed in</button>')

  const loggedOut: PageUtils['loggedOut'] = client =>
    message('Signed out', client != null ? `You are signed out of ${client}.` : 'You are signed out.')

  return { escape, picker, message, logout, loggedOut }
}

export const pageUtils = createPageUtils()
