import { afterAll, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TestEnv } from '@owlmeans/viable-common'
import { TestKitMisconfigured } from '../src/errors.js'
import { makeProbeIdentity } from '../src/probe/identity.js'
import { PROBE_MIN_SECRET_LENGTH } from '../src/probe/consts.js'
import { probeHelper } from '../src/probe.js'

/** The probe header the template's api reads (`sources/api/src/probe.ts`), built from the ticket path. Offline. */

const dir = mkdtempSync(join(tmpdir(), 'viable-test-kit-probe-'))
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

const SECRET = 's'.repeat(PROBE_MIN_SECRET_LENGTH + 8)
const ticketAt = (name: string, ticket: object): string => {
  const path = join(dir, name)
  writeFileSync(path, JSON.stringify(ticket))

  return path
}

describe('viable-test-kit — probe organization key', () => {
  test('is the template\'s derivation: `probekey` + the first 16 hex digits of the slug\'s sha-256', () => {
    // The template's `probeEntityOf` (`sources/api/src/probe.ts`).
    const templateKeyOf = (slug: string): string => `probekey${createHash('sha256').update(slug).digest('hex').slice(0, 16)}`

    expect(probeHelper.organizationKeyOf('probe')).toBe('probekeyba9c736f19e7f60b')
    expect(probeHelper.organizationKeyOf('probe-other')).toBe('probekeyca6ad79aa8999c54')
    for (const slug of ['probe', 'probe-other', 'probe-tenant-2']) expect(probeHelper.organizationKeyOf(slug)).toBe(templateKeyOf(slug))
    expect(() => probeHelper.organizationKeyOf('acme')).toThrow(TypeError)
  })
})

describe('viable-test-kit — probe header', () => {
  test('writes scheme, secret, profile id, organization and permissions as the template parses them', () => {
    const ticket = { secret: SECRET, expiresAt: Date.now() + 60_000 }
    const header = probeHelper.header({ persona: 'owner', permissions: ['project--admin'] }, ticket)

    expect(header).toBe(`Probe ${SECRET} email-otp:probe-owner probe project--admin`)
    // What the template's `probeClaimOf` does with it.
    const [scheme, secret, profileId, entity, permissions, ...rest] = header.trim().split(/\s+/)
    expect(scheme!.toUpperCase()).toBe('PROBE')
    expect(rest).toEqual([])
    expect(secret).toBe(SECRET)
    expect(profileId).toBe('email-otp:probe-owner')
    expect(entity).toBe('probe')
    expect(permissions!.split(',')).toEqual(['project--admin'])
  })

  test('an absent permission list is "-", records travel as name@id, another organization is kept', () => {
    const ticket = { secret: SECRET, expiresAt: Date.now() + 60_000 }

    expect(probeHelper.header({ persona: 'user' }, ticket)).toEndWith('email-otp:probe-user probe -')
    expect(probeHelper.header({ persona: 'other-org-member', organization: 'probe-other', permissions: ['task--view@t1', 'task--list'] }, ticket))
      .toEndWith('email-otp:probe-other-org-member probe-other task--view@t1,task--list')
    expect(probeHelper.profileIdOf('email-otp:probe-x')).toBe('email-otp:probe-x')
  })

  test('refuses what the wire cannot carry', () => {
    const ticket = { secret: SECRET, expiresAt: Date.now() + 60_000 }

    expect(() => probeHelper.header({ persona: 'two words' }, ticket)).toThrow(TypeError)
    expect(() => probeHelper.header({ persona: 'x', organization: 'acme' }, ticket)).toThrow(/must start with "probe"/)
    expect(() => probeHelper.header({ persona: 'x', permissions: ['a,b'] }, ticket)).toThrow(TypeError)
    expect(() => probeHelper.profileIdOf('')).toThrow(TypeError)
  })

  test('reads a ticket only while it is valid', () => {
    expect(probeHelper.readTicket(ticketAt('ok.json', { secret: SECRET, expiresAt: Date.now() + 60_000 }))?.secret).toBe(SECRET)
    expect(probeHelper.readTicket(ticketAt('expired.json', { secret: SECRET, expiresAt: Date.now() - 1 }))).toBeNull()
    expect(probeHelper.readTicket(ticketAt('short.json', { secret: 'short', expiresAt: Date.now() + 60_000 }))).toBeNull()
    expect(probeHelper.readTicket(join(dir, 'missing.json'))).toBeNull()
  })

  test('the identity of a ticket path reads the ticket afresh and names the variable when there is none', () => {
    const path = ticketAt('renewed.json', { secret: SECRET, expiresAt: Date.now() + 60_000 })
    const identity = makeProbeIdentity(path)
    expect(identity.header({ persona: 'user' })).toStartWith(`Probe ${SECRET} `)

    const renewed = 'r'.repeat(PROBE_MIN_SECRET_LENGTH)
    ticketAt('renewed.json', { secret: renewed, expiresAt: Date.now() + 60_000 })
    expect(identity.header({ persona: 'user' })).toStartWith(`Probe ${renewed} `)

    expect(() => makeProbeIdentity(join(dir, 'none.json')).header({ persona: 'user' })).toThrow(TestKitMisconfigured)
    expect(probeHelper.ticketPath({ [TestEnv.ProbeTicket]: path })).toBe(path)
    expect(probeHelper.ticketPath({})).toBeNull()
  })
})
