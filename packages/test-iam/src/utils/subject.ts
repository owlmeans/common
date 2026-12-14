import { createHash } from 'node:crypto'
import { base58 } from '@scure/base'
import { PROFILE_DIGEST_LENGTH } from '../consts.local.js'
import type { SubjectUtils } from './subject/types.js'

export const createSubjectUtils = (): SubjectUtils => {
  const digest = (text: string): string => base58.encode(createHash('sha256').update(text).digest())

  const profileIdOf = (clientId: string, accountId: string): string =>
    `${clientId}:${digest(`${accountId}:${clientId}`).slice(0, PROFILE_DIGEST_LENGTH)}`

  const usernameOf = (profileId: string): string =>
    profileId.slice(profileId.lastIndexOf(':') + 1).replace(/\W/g, '_').substring(0, 20)

  const slugOf = (text: string): string => {
    const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 48)

    return slug.length >= 3 ? slug : `org-${slug === '' ? digest(text).slice(0, 6).toLowerCase() : slug}`
  }

  const personaIdOf = (email: string): string => `member-${slugOf(email.trim().toLowerCase())}`

  const entityKeyOf = (organizationId: string): string => `key-${digest(`entity:${organizationId}`).slice(0, 16)}`

  return { profileIdOf, usernameOf, personaIdOf, slugOf, entityKeyOf }
}

export const subjectUtils = createSubjectUtils()
