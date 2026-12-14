import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { TestEnv } from '@owlmeans/viable-common'
import {
  PROBE_ENTITY_PREFIX, PROBE_KEY_HASH_CHARS, PROBE_KEY_PREFIX, PROBE_MIN_SECRET_LENGTH, PROBE_NONE, PROBE_PROFILE_PREFIX,
  PROBE_SCHEME,
} from './probe/consts.js'
import type { ProbeHelper, ProbeTicket } from './probe/types.js'

export const createProbeHelper = (): ProbeHelper => {
  const token = (what: string, value: string): string => {
    if (value === '' || /[\s,]/.test(value)) {
      throw new TypeError(`probe ${what} "${value}" cannot travel in the header (empty, whitespace or comma)`)
    }

    return value
  }

  const ticketPath: ProbeHelper['ticketPath'] = (source = process.env) => {
    const path = source[TestEnv.ProbeTicket]

    return path == null || path.trim() === '' ? null : path.trim()
  }

  const readTicket: ProbeHelper['readTicket'] = (path, now = Date.now()) => {
    try {
      const ticket = JSON.parse(readFileSync(path, 'utf8')) as Partial<ProbeTicket> | null
      if (typeof ticket?.secret !== 'string' || ticket.secret.length < PROBE_MIN_SECRET_LENGTH) return null
      if (typeof ticket.expiresAt !== 'number' || ticket.expiresAt <= now) return null

      return { secret: ticket.secret, expiresAt: ticket.expiresAt }
    } catch {
      return null
    }
  }

  const profileIdOf: ProbeHelper['profileIdOf'] = persona => {
    const profileId = persona.startsWith(PROBE_PROFILE_PREFIX) ? persona : `${PROBE_PROFILE_PREFIX}${persona}`
    if (profileId.length === PROBE_PROFILE_PREFIX.length) {
      throw new TypeError('probe persona is empty')
    }

    return token('persona', profileId)
  }

  const organizationKeyOf: ProbeHelper['organizationKeyOf'] = organization => {
    if (typeof organization !== 'string' || !organization.startsWith(PROBE_ENTITY_PREFIX)) {
      throw new TypeError(`probe organization "${String(organization)}" must start with "${PROBE_ENTITY_PREFIX}"`)
    }

    return `${PROBE_KEY_PREFIX}${createHash('sha256').update(organization).digest('hex').slice(0, PROBE_KEY_HASH_CHARS)}`
  }

  const header: ProbeHelper['header'] = (claim, ticket) => {
    const organization = token('organization', claim.organization ?? PROBE_ENTITY_PREFIX)
    if (!organization.startsWith(PROBE_ENTITY_PREFIX)) {
      throw new TypeError(`probe organization "${organization}" must start with "${PROBE_ENTITY_PREFIX}"`)
    }
    const permissions = (claim.permissions ?? []).map(permission => token('permission', permission))

    return [
      PROBE_SCHEME,
      ticket.secret,
      profileIdOf(claim.persona),
      organization,
      permissions.length > 0 ? permissions.join(',') : PROBE_NONE,
    ].join(' ')
  }

  return { ticketPath, readTicket, profileIdOf, organizationKeyOf, header }
}

export const probeHelper = createProbeHelper()

