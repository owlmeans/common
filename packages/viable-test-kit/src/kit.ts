import { TestEnv, TestLevel } from '@owlmeans/viable-common'
import { makeTestApiKit } from './api.js'
import { testBotKit } from './bot.js'
import { createTestBrowserKit } from './browser.js'
import { testCriteriaHelper } from './criteria.js'
import { createTestDataKit } from './data.js'
import { testEnvHelper } from './env.js'
import { createTestJobsKit } from './jobs.js'
import type { TestKit, TestKitOptions } from './kit/types.js'
import { modelEndpointHelper } from './model/endpoint.js'
import { connectFakeModel } from './model/remote.js'
import { createRelayModel } from './model/relay.js'
import type { FakeModel } from './model/types.js'
import { personaHelper } from './personas.js'
import type { PersonaSource, TestPersona } from './personas/types.js'
import { makeProbeIdentity } from './probe/identity.js'

/** A test kit over the environment of a level. */
export const makeTestKit = (opts: TestKitOptions = {}): TestKit => {
  const level = opts.level ?? opts.env?.level ?? TestLevel.Unit
  const env = opts.env ?? testEnvHelper.read(level)

  const modelOf = (): FakeModel => {
    const endpoint = modelEndpointHelper.classify(env.modelUrl)
    switch (endpoint.kind) {
      case 'unset': return createRelayModel('', `${TestEnv.ModelUrl} is not set — run the tests with a viable-test-kit preload`)
      case 'relay': return createRelayModel(endpoint.url, endpoint.reason)
      case 'loopback': return connectFakeModel({ url: endpoint.url, ...(env.modelKey != null ? { key: env.modelKey } : {}) })
    }
  }

  const isPersonaList = (value: readonly TestPersona[] | PersonaSource): value is readonly TestPersona[] => Array.isArray(value)
  let personas: TestPersona[] = opts.personas == null
    ? personaHelper.derive()
    : isPersonaList(opts.personas) ? [...opts.personas] : personaHelper.derive(opts.personas)

  const model = opts.model ?? modelOf()
  const probe = env.probeTicket != null ? makeProbeIdentity(env.probeTicket) : null
  const api = makeTestApiKit({
    apps: () => env.apps,
    probe: () => probe,
    personas: () => personas,
    ...(opts.protocols != null ? { protocols: opts.protocols } : {}),
  })
  const data = createTestDataKit({ ...(env.dbSchema != null ? { schema: env.dbSchema } : {}), ...opts.data })
  const jobs = createTestJobsKit(opts.jobs)
  const browser = createTestBrowserKit({
    apps: () => env.apps,
    personas: () => personas,
    ...(env.identities != null ? { identities: env.identities } : {}),
    ...(env.artifacts != null ? { artifacts: env.artifacts } : {}),
    chromiumArgs: env.chromiumArgs,
  })

  const usePersonas: TestKit['usePersonas'] = value => {
    personas = isPersonaList(value) ? [...value] : personaHelper.derive(value)

    return [...personas]
  }

  return {
    level,
    env,
    model,
    probe,
    api,
    data,
    jobs,
    browser,
    bot: testBotKit,
    criteria: testCriteriaHelper,
    personas: () => [...personas],
    usePersonas,
    persona: key => personaHelper.find(personas, key),
    reset: async () => await data.reset(),
    signIn: async (page, persona, signOpts) => { await browser.signIn(page, persona, signOpts) },
    close: async () => {
      await data.close()
      await jobs.close()
      await browser.close()
    },
  }
}
