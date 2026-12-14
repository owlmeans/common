import { FakeModelError } from '../errors.js'
import { FAKE_MODEL_FAILING_REFUSALS } from './consts.js'
import type { ScriptedAssertion } from './types.local.js'

export const createScriptedAssertion = (): ScriptedAssertion => {
  let next = 0

  const unscripted: ScriptedAssertion['unscripted'] = calls =>
    calls.filter(call => call.refusal === 'unscripted' && call.retryOf == null)

  const assert: ScriptedAssertion['assert'] = calls => {
    const fresh = calls.filter(call => call.index >= next)
    if (fresh.length > 0) next = Math.max(...fresh.map(call => call.index)) + 1
    const failing = fresh.filter(call => call.refusal != null && call.retryOf == null
      && FAKE_MODEL_FAILING_REFUSALS.includes(call.refusal))
    if (failing.length === 0) return

    throw new FakeModelError([
      `${failing.length} model call(s) the script did not answer:`,
      ...failing.map(call => `  #${call.index} ${call.refusal}: ${call.error ?? call.summary}`),
    ].join('\n'))
  }

  return { assert, unscripted }
}
