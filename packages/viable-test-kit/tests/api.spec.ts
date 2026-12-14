import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_GUARD } from '@owlmeans/auth-common'
import { contract, openProtocol, protocol, typed } from '@owlmeans/entrypoint'
import { configureLog, logConfig } from '@owlmeans/log'
import { route } from '@owlmeans/route'
import { ProjectArea, TestLevel } from '@owlmeans/viable-common'
import { TestKitMisconfigured } from '../src/errors.js'
import { makeTestKit } from '../src/kit.js'
import type { TestKit } from '../src/kit/types.js'
import { createRelayModel } from '../src/model/relay.js'
import type { TestPersona } from '../src/personas/types.js'

/**
 * Typed calls by protocol declarations through the client-entrypoint composition, authenticated by
 * the probe header — against a loopback server that echoes what it received. Offline.
 */

interface Echo {
  path: string
  auth: string | null
}

const base = openProtocol(route('api:kit-spec', '/spec'))
const tree = {
  base,
  open: protocol(route('api:kit-spec:open', '/open', { parent: base }), contract(typed<Echo>())),
  user: protocol(route('api:kit-spec:user', '/user', { parent: base }), contract(typed<Echo>()), { guards: DEFAULT_GUARD }),
  missing: protocol(route('api:kit-spec:missing', '/missing', { parent: base }), contract(typed<Echo>())),
  resource: protocol(
    route('api:kit-spec:resource', '/resource/:resId', { parent: base }),
    contract.request({ params: typed<{ resId: string }>() }, typed<Echo>()),
    { guards: DEFAULT_GUARD },
  ),
}
const stray = protocol(route('api:kit-spec:stray', '/stray'), contract(typed<Echo>()))

/**
 * A project split into apps: main's tree and checkin's reuse the SAME aliases (each app's tree is stamped from main's),
 * and share one declaration object (a standing part both trees import, like the IAM routes).
 */
const shared = protocol(route('api:kit-apps:shared', '/shared'), contract(typed<Echo>()), { guards: DEFAULT_GUARD })
const shiftsOf = () => {
  const root = openProtocol(route('api:kit-apps', '/apps'))

  return {
    root,
    shifts: protocol(route('api:kit-apps:shifts', '/shifts', { parent: root }), contract(typed<Echo>()), { guards: DEFAULT_GUARD }),
    missing: protocol(route('api:kit-apps:missing', '/missing', { parent: root }), contract(typed<Echo>()), { guards: DEFAULT_GUARD }),
    shared,
  }
}
const mainTree = shiftsOf()
const checkinTree = { ...shiftsOf(), desk: protocol(route('api:kit-apps:desk', '/desk'), contract(typed<Echo>())) }
const persona = (key: string, app: string): TestPersona => ({
  key, label: key, app, area: key, kind: ProjectArea.User, organization: 'probe', tenanted: false,
  permissions: [`project--${key}`], signedIn: true, path: `/${key}`,
})

const SECRET = 'p'.repeat(40)
const dir = mkdtempSync(join(tmpdir(), 'viable-test-kit-api-'))
let server: Server
let kit: TestKit
let split: TestKit
let level: ReturnType<typeof logConfig>['level']

beforeAll(async () => {
  level = logConfig().level
  configureLog({ level: 'silent' })
  server = createServer((req: IncomingMessage, res) => {
    if ((req.url ?? '').endsWith('/missing')) { res.writeHead(404, { 'content-type': 'application/json' }).end('{}'); return }
    const body = JSON.stringify({ path: req.url ?? '', auth: req.headers.authorization ?? null } satisfies Echo)
    res.writeHead(200, { 'content-type': 'application/json' }).end(body)
  })
  await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve) })
  const port = (server.address() as AddressInfo).port
  const ticket = join(dir, 'viable-probe.json')
  writeFileSync(ticket, JSON.stringify({ secret: SECRET, expiresAt: Date.now() + 3_600_000 }))
  kit = makeTestKit({
    level: TestLevel.Integration,
    env: {
      level: TestLevel.Integration,
      apps: [{ name: 'main', webUrl: 'http://127.0.0.1:1', apiUrl: `http://127.0.0.1:${port}/api` }],
      probeTicket: ticket,
      chromiumArgs: [],
      missing: [],
    },
    model: createRelayModel('', 'not used'),
    protocols: tree,
  })
  split = makeTestKit({
    level: TestLevel.Integration,
    env: {
      level: TestLevel.Integration,
      apps: [
        { name: 'main', webUrl: 'http://127.0.0.1:1', apiUrl: `http://127.0.0.1:${port}/api` },
        { name: 'checkin', webUrl: 'http://127.0.0.1:1/checkin', apiUrl: `http://127.0.0.1:${port}/checkin/api` },
      ],
      probeTicket: ticket,
      chromiumArgs: [],
      missing: [],
    },
    model: createRelayModel('', 'not used'),
    personas: [persona('user', 'main'), persona('kiosk', 'checkin')],
  })
  // What a split project's tests/kit/index.ts registers: main's tree for every app and as main's, each app's as its own.
  split.api.use(mainTree)
  split.api.use(mainTree, 'main')
  split.api.use(checkinTree, 'checkin')
})
afterAll(async () => {
  await new Promise<void>(resolve => { server.close(() => { resolve() }) })
  rmSync(dir, { recursive: true, force: true })
  configureLog({ level })
})

describe('viable-test-kit — api', () => {
  test('a persona\'s guarded call carries its probe header, under the api base path', async () => {
    const echo = await kit.api.as('owner').call(tree.user)

    expect(echo.path).toBe('/api/spec/user')
    expect(echo.auth).toBe(`Probe ${SECRET} email-otp:probe-owner probe project--admin`)
  })

  test('params are typed by the declaration; organization and permissions can be overridden', async () => {
    const echo = await kit.api.as('member', { organization: 'probe-other', permissions: ['task--view@r1'] })
      .call(tree.resource, { params: { resId: 'r1' } })

    expect(echo.path).toBe('/api/spec/resource/r1')
    expect(echo.auth).toBe(`Probe ${SECRET} email-otp:probe-member probe-other task--view@r1`)
  })

  test('one request object reused by two personas carries each one\'s own identity, and is left as it was', async () => {
    const request = { params: { resId: 'r1' } }
    const owner = await kit.api.as('owner').call(tree.resource, request)
    const member = await kit.api.as('member').call(tree.resource, request)

    expect(owner.auth).toContain('probe-owner')
    expect(member.auth).toContain('probe-member')
    expect(request).toEqual({ params: { resId: 'r1' } })
  })

  test('a client names the organization it acts in and that organization\'s key; a guest has none', () => {
    expect(kit.api.as('owner')).toMatchObject({ organization: 'probe', organizationKey: 'probekeyba9c736f19e7f60b' })
    expect(kit.api.as('member', { organization: 'probe-other' }))
      .toMatchObject({ organization: 'probe-other', organizationKey: 'probekeyca6ad79aa8999c54' })
    expect(kit.api.guest()).toMatchObject({ organization: null, organizationKey: null })
    expect(kit.api.organizationKeyOf()).toBe('probekeyba9c736f19e7f60b')
    expect(kit.api.organizationKeyOf('probe-other')).toBe('probekeyca6ad79aa8999c54')
  })

  test('a guest — or the guest persona — sends no authentication', async () => {
    expect((await kit.api.guest().call(tree.user)).auth).toBeNull()
    expect((await kit.api.as('guest').call(tree.user)).auth).toBeNull()
    expect((await kit.api.as('user').call(tree.open)).auth).toBeNull()
  })

  test('a call the api refuses by status names its method, address, alias and app, keeping the status (4.5-P2-r5)', async () => {
    const refused = await kit.api.as('user').call(tree.missing).then(() => null, (error: Error) => error)

    expect(refused?.message).toStartWith('api:client:status:404 (GET http://127.0.0.1:')
    expect(refused?.message).toContain('/api/spec/missing — api:kit-spec:missing, as user on app main)')
  })

  test('a protocol the kit was not given is refused, naming it', async () => {
    await expect(kit.api.as('user').call(stray)).rejects.toBeInstanceOf(TestKitMisconfigured)
  })

  test('trees added later reach the clients built after', async () => {
    kit.api.use({ stray })
    expect((await kit.api.as('user').call(stray)).path).toBe('/api/stray')
  })
})

describe('viable-test-kit — api of a project split into apps (F5b-9)', () => {
  test('a client given no app calls another app\'s protocol on that app\'s api, as the same persona and organization', async () => {
    const client = split.api.as('user', { organization: 'probe-other', permissions: ['shift--view'] })
    const echo = await client.call(checkinTree.shifts)

    expect(client.app).toBe('main')
    expect(echo.path).toBe('/checkin/api/apps/shifts')
    expect(echo.auth).toBe(`Probe ${SECRET} email-otp:probe-user probe-other shift--view`)
  })

  test('the declaration decides, not the alias: main\'s twin of the same alias stays on main', async () => {
    expect(checkinTree.shifts.alias).toBe(mainTree.shifts.alias)
    expect((await split.api.as('user').call(mainTree.shifts)).path).toBe('/api/apps/shifts')
    expect((await split.api.as('user').call(checkinTree.shifts)).path).toBe('/checkin/api/apps/shifts')
  })

  test('the persona\'s app is a default too: an app\'s persona calls main\'s protocol on main\'s api', async () => {
    const client = split.api.as('kiosk')
    expect(client.app).toBe('checkin')
    expect((await client.call(checkinTree.desk)).path).toBe('/checkin/api/desk')
    expect((await client.call(mainTree.shifts)).path).toBe('/api/apps/shifts')
  })

  test('a declaration given for two apps stays on the client\'s app', async () => {
    expect((await split.api.as('user').call(shared)).path).toBe('/api/shared')
    expect((await split.api.as('kiosk').call(shared)).path).toBe('/checkin/api/shared')
  })

  test('a guest given no app follows the protocol\'s app too', async () => {
    const echo = await split.api.guest().call(checkinTree.desk)
    expect(echo).toEqual({ path: '/checkin/api/desk', auth: null })
  })

  test('a client given { app } keeps every call on that app, the refusal naming it and the app the protocol is registered for', async () => {
    const refused = await split.api.as('user', { app: 'main' }).call(checkinTree.missing).then(() => null, (error: Error) => error)

    expect(refused?.message).toStartWith('api:client:status:404 (GET http://127.0.0.1:')
    expect(refused?.message).toContain('/api/apps/missing — api:kit-apps:missing, as user on app main; registered for app checkin)')
    expect(refused?.message).not.toContain('/checkin/')
    await expect(split.api.as('user', { app: 'main' }).call(checkinTree.desk)).rejects.toThrow(
      'entrypoint api:kit-apps:desk is not in the protocols the kit was given for app main (kit.api.use(...)); registered for app checkin',
    )
  })

  test('a refused call names the app it was routed to', async () => {
    const refused = await split.api.as('user').call(checkinTree.missing).then(() => null, (error: Error) => error)

    expect(refused?.message).toContain('/checkin/api/apps/missing — api:kit-apps:missing, as user on app checkin)')
  })

  test('a tree used again without an app erases no app it was given for', async () => {
    split.api.use(checkinTree)
    expect((await split.api.as('user').call(checkinTree.desk)).path).toBe('/checkin/api/desk')
    expect((await split.api.as('user').call(checkinTree.shifts)).path).toBe('/checkin/api/apps/shifts')
    expect((await split.api.as('user').call(mainTree.shifts)).path).toBe('/api/apps/shifts')
  })
})
