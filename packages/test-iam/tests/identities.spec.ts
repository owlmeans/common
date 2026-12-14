import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { IAM_MOCK_PERSONA_COOKIE } from '../src/consts.js'
import type { IamMock } from '../src/types.js'
import { startFixture } from './_tools/fixtures.js'

let mock: IamMock

beforeAll(async () => {
  mock = await startFixture()
  mock.personas.add({ id: 'dana', label: 'Dana Admin', email: 'dana@example.test', organization: 'acme', app: 'admin' })
})

afterAll(async () => { await mock.stop() })

describe('@owlmeans/test-iam — the identities file a test kit reads', () => {
  test('each persona\'s identity names the issuer, its login_hint and one persona cookie on the issuer\'s origin', () => {
    const identities = mock.identities(['http://localhost:4100'])
    const bob = identities.find(identity => identity.persona === 'bob')!

    // The test kit's `TestIdentity` (viable-common): `issuer` turns the login_hint on, `cookie` is set before sign-in.
    expect(bob.issuer).toBe(mock.issuer)
    expect(bob.loginHint).toBe('bob')
    expect(bob.label).toBe('Bob Member')
    expect(bob.cookie).toEqual({ name: IAM_MOCK_PERSONA_COOKIE, value: 'bob', url: mock.origin })
    expect(bob.app).toBeUndefined()
    expect(identities.find(identity => identity.persona === 'dana')?.app).toBe('admin')
    // The browser-automation cookies stay: the issuer's host and every web origin's host.
    expect(bob.cookies.map(cookie => cookie.domain)).toEqual(['127.0.0.1', 'localhost'])
  })

  test('the identities survive JSON as the host writes them', () => {
    const [first] = JSON.parse(JSON.stringify(mock.identities())) as Array<Record<string, unknown>>
    expect(Object.keys(first).sort()).toEqual(['cookie', 'cookies', 'email', 'issuer', 'label', 'loginHint', 'name', 'persona'])
  })
})
