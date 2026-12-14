import { CLIENTS, PORTAL, startFixture } from './_tools/fixtures.js'
import { makeHttpAgent } from './_tools/http.js'
import { makeRelyingParty } from './_tools/rp.js'
import { describeIamContract } from './contract/suite.js'

/** The contract suite against the mock: the tenanted portal client, alice signed in by her login_hint. */
describeIamContract('the mock', async () => {
  const mock = await startFixture()
  const rp = await makeRelyingParty(mock)
  const client = CLIENTS().find(item => item.id === PORTAL)!

  return {
    issuer: mock.issuer,
    client: { id: client.id, secret: client.secret! },
    tenanted: true,
    signIn: async scope => {
      const { tokens } = await rp.signIn(makeHttpAgent(), PORTAL, { loginHint: 'alice', scope })

      return { access_token: String(tokens.access_token), id_token: String(tokens.id_token) }
    },
    close: async () => { await mock.stop() },
  }
})
