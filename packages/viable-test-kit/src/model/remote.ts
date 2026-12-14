import { FakeModelScriptError, TestKitMisconfigured } from '../errors.js'
import { createScriptedAssertion } from './assertion.js'
import { FAKE_MODEL_BASE_PATH, FAKE_MODEL_CONTROL_PATH } from './consts.js'
import { scriptFixtureHelper } from './fixture.js'
import type { FakeModel, FakeModelCall, FakeModelConnectOptions } from './types.js'

/**
 * A handle on a fake model another process serves, through its control API — what the integration
 * and e2e preloads use when the executor's process already serves the model port.
 */
export const connectFakeModel = (opts: FakeModelConnectOptions): FakeModel => {
  const parsed = new URL(opts.url)
  const origin = parsed.origin
  const url = parsed.pathname.replace(/\/+$/, '') === '' ? `${origin}${FAKE_MODEL_BASE_PATH}` : opts.url.replace(/\/+$/, '')
  const assertion = createScriptedAssertion()

  const control = async (action: string, method: 'GET' | 'POST', body?: object): Promise<unknown> => {
    const response = await fetch(`${origin}${FAKE_MODEL_CONTROL_PATH}/${action}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(opts.key != null ? { authorization: `Bearer ${opts.key}` } : {}),
      },
      ...(body != null ? { body: JSON.stringify(body) } : {}),
    })
    const text = await response.text()
    let data: unknown = {}
    try {
      data = text === '' ? {} : JSON.parse(text)
    } catch {
      throw new TestKitMisconfigured(`the model endpoint at ${origin} is not a fake model (control ${action} answered no JSON)`)
    }
    if (!response.ok) {
      const message = (data as { error?: { message?: string } }).error?.message ?? `HTTP ${response.status}`
      if (response.status === 400 && action === 'script') {
        throw new FakeModelScriptError(message.replace(/^fake model script: /, ''))
      }
      throw new TestKitMisconfigured(`fake model control ${action} failed: ${message}`)
    }

    return data
  }

  const calls = async (): Promise<FakeModelCall[]> => {
    const data = await control('calls', 'GET') as { calls?: unknown }
    if (!Array.isArray(data.calls)) throw new TestKitMisconfigured(`the model endpoint at ${origin} is not a fake model`)

    return data.calls as FakeModelCall[]
  }

  const script: FakeModel['script'] = async entries => { await control('script', 'POST', { entries }) }

  return {
    url,
    ...(opts.key != null ? { key: opts.key } : {}),
    scripted: true,
    script,
    load: async path => { await script(await scriptFixtureHelper.read(path)) },
    calls,
    unscripted: async () => assertion.unscripted(await calls()),
    reset: async opts => { await control('reset', 'POST', opts ?? {}) },
    assertScripted: async () => { assertion.assert(await calls()) },
  }
}
