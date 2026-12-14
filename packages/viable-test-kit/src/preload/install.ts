import { afterAll, afterEach } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { logger } from '@owlmeans/log'
import { TestEnv, TestLevel } from '@owlmeans/viable-common'
import { TEST_ARTIFACTS_DEFAULT_DIR } from '../browser/consts.js'
import { testEnvHelper } from '../env.js'
import { makeTestKit } from '../kit.js'
import { testKitRegistry } from '../kit/registry.js'
import { FAKE_MODEL_HOST } from '../model/consts.js'
import { modelEndpointHelper } from '../model/endpoint.js'
import { startFakeModel } from '../model.js'
import { createRelayModel } from '../model/relay.js'
import { connectFakeModel } from '../model/remote.js'
import type { PreloadHelper } from './types.js'

const log = logger('viable-test-kit:preload')

export const createPreloadHelper = (): PreloadHelper => {
  const model: PreloadHelper['model'] = async (url, key) => {
    const endpoint = modelEndpointHelper.classify(url)
    if (endpoint.kind === 'unset') {
      const token = key ?? `scripted-${randomUUID()}`
      const server = await startFakeModel({ key: token })
      // Set before any test file loads, so `lib/llm.ts` reads the fake when it is evaluated.
      process.env[TestEnv.ModelUrl] = server.url
      process.env[TestEnv.ModelKey] = token

      return { handle: server, stop: server.stop }
    }
    if (endpoint.kind === 'relay') {
      return { handle: createRelayModel(endpoint.url, endpoint.reason) }
    }
    const { parsed } = endpoint
    const port = Number(parsed.port !== '' ? parsed.port : parsed.protocol === 'https:' ? 443 : 80)
    const host = parsed.hostname === '[::1]' ? '::1' : FAKE_MODEL_HOST
    try {
      const server = await startFakeModel({ port, host, ...(key != null ? { key } : {}) })

      return { handle: server, stop: server.stop }
    } catch (error) {
      if ((error as { code?: string }).code !== 'EADDRINUSE') throw error
    }
    const remote = connectFakeModel({ url: endpoint.url, ...(key != null ? { key } : {}) })
    try {
      await remote.calls()

      return { handle: remote }
    } catch (error) {
      log.warn('The model port is taken by something that is not a fake model; scripting is off', error)

      return { handle: createRelayModel(endpoint.url, `port ${port} is served by something that is not a fake model`) }
    }
  }

  const install: PreloadHelper['install'] = async level => {
    const read = testEnvHelper.read(level)
    const settled = await model(read.modelUrl, read.modelKey)
    const env = testEnvHelper.read(level)
    const kit = testKitRegistry.seat(makeTestKit({ level, env, model: settled.handle }))
    if (level === TestLevel.E2e) {
      await mkdir(resolve(env.artifacts ?? join(process.cwd(), TEST_ARTIFACTS_DEFAULT_DIR)), { recursive: true })
    }

    afterEach(async () => {
      try {
        await kit.model.assertScripted()
      } finally {
        await kit.model.reset({ test: true })
      }
    })
    afterAll(async () => {
      await kit.close()
      await settled.stop?.()
    })

    return kit
  }

  return { install, model }
}

export const preloadHelper = createPreloadHelper()
