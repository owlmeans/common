import { createServer } from 'node:net'
import { IamDefaultClass } from '@owlmeans/iam'
import { startIamMock } from '../../src/mock.js'
import type { IamMock, IamMockClientInput, IamMockPersona, IamMockState } from '../../src/types.js'

/** A single-tenant app: its subjects act in the organization that owns it. */
export const SHOP = 'shop-preview'
/** A tenanted app (`users`): its subjects act in organizations of their own. */
export const PORTAL = 'portal-preview'
/** The organization that owns both apps. */
export const OWNER = 'owner-entity'
/** The permission that lists every organization of a client. */
export const ADMIN = 'project--admin'

export const CALLBACK = (clientId: string): string => `http://127.0.0.1:9/${clientId}/callback`
export const LOGGED_OUT = (clientId: string): string => `http://127.0.0.1:9/${clientId}/logged-out`

export const PERSONAS: IamMockPersona[] = [
  {
    id: 'alice', label: 'Alice Owner', email: 'alice@example.test', organization: 'acme', owner: true,
    groups: ['admins'], memberships: [{ organization: 'beta', groups: ['viewers'] }],
    permissions: [ADMIN, { permission: 'order--edit', client: SHOP }],
  },
  { id: 'bob', label: 'Bob Member', email: 'bob@example.test', organization: 'acme', groups: ['editors'] },
  { id: 'carol', label: 'Carol Disabled', email: 'carol@example.test', disabled: true },
]

export const CLIENTS = (): IamMockClientInput[] => [
  { id: SHOP, entityId: OWNER, redirectUris: [CALLBACK(SHOP)], postLogoutRedirectUris: [LOGGED_OUT(SHOP)], secret: 'shop-secret' },
  {
    id: PORTAL, entityId: OWNER, redirectUris: [CALLBACK(PORTAL)], secret: 'portal-secret', config: { users: true },
  },
]

/** An unused loopback port, released before it is answered. */
export const freePort = async (): Promise<number> => await new Promise((resolve, reject) => {
  const server = createServer()
  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    const port = typeof address === 'object' && address != null ? address.port : 0
    server.close(() => { resolve(port) })
  })
})

/** The fixture mock: personas, clients and their definitions. */
export const startFixture = async (opts: { port?: number, state?: IamMockState } = {}): Promise<IamMock> => {
  const port = opts.port ?? await freePort()
  if (opts.state != null) {
    return await startIamMock({ port, state: opts.state, adminPermission: ADMIN })
  }
  const mock = await startIamMock({ port, personas: PERSONAS, clients: CLIENTS(), adminPermission: ADMIN })
  mock.permissions.register(SHOP, 'order', { permission: 'view', area: 'user', defaultClass: IamDefaultClass.User })
  mock.permissions.register(SHOP, 'order', { permission: 'edit', area: 'user' })
  mock.permissions.register(PORTAL, 'project', { permission: 'admin', area: 'user', managed: true })
  mock.permissions.register(PORTAL, 'ticket', {
    permission: 'close', area: 'user', entityScoped: true, defaultClass: IamDefaultClass.Owner,
  })
  mock.permissions.register(PORTAL, 'ticket', { permission: 'assign', area: 'user', entityScoped: true })

  return mock
}

/** The payload of a JWT, unverified — the spec reads what the provider minted. */
export const payloadOf = (jwt: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'))
