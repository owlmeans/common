import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { CapabilityGrantKey } from '../src/stack/index.js'
import type { StackCapabilities, StackRef } from '../src/stack/index.js'
import { WORKCARD_CAPABILITY_KINDS, WorkcardDesignCapabilitiesSchema, workcardCapabilitiesHelper } from '../src/design/index.js'
import type { WorkcardDesignCapabilities } from '../src/design/index.js'
import { ViableProjectFieldsSchema } from '../src/planning/index.js'
import * as barrel from '../src/index.js'

const ajv = new Ajv({ allErrors: true, strict: false })

/**
 * Planning kits and the bot family as grants (master plan §3.7 "Capabilities"): a project whose case did not
 * stage them gains them later, through a question that leads to installing the part — so both are grant keys
 * a design may need and grant, and the planning mount has a stack flag of its own (the bot's exists).
 */
describe('viable-common — the planning and bot grant keys', () => {
  test('two wire values appended after every earlier key, so no earlier order moves', () => {
    expect([CapabilityGrantKey.Planning, CapabilityGrantKey.Bot]).toEqual(['planning', 'bot'] as CapabilityGrantKey[])
    // `documents` and `media` were appended after them in their turn: what holds is the order, never that these two stay last.
    expect(Object.values(CapabilityGrantKey).slice(-5)).toEqual(['payment', 'planning', 'bot', 'documents', 'media'] as CapabilityGrantKey[])
    expect(barrel.CapabilityGrantKey.Planning).toBe(CapabilityGrantKey.Planning)
    expect(WORKCARD_CAPABILITY_KINDS.slice(-5)).toEqual(['planning', 'bot', 'documents', 'media', 'library'])
  })

  test('a design may need and grant either one', () => {
    const block = ajv.compile(WorkcardDesignCapabilitiesSchema)
    for (const key of [CapabilityGrantKey.Planning, CapabilityGrantKey.Bot]) {
      const capabilities: WorkcardDesignCapabilities = {
        needs: [{ key: `need-${key}`, kind: key, side: 'backend', quote: `the card asks for ${key}`, purpose: `Serve ${key}.` }],
        grants: [{ need: `need-${key}`, source: 'stack', capability: key, packages: [], status: 'planned' }],
      }
      expect({ key, valid: block(capabilities) }).toEqual({ key, valid: true })
      expect(workcardCapabilitiesHelper.grantKeysOf({ capabilities })).toEqual([key])
    }
  })

  test('the canonical grant list orders them after payment; a project card records them', () => {
    expect(workcardCapabilitiesHelper.unionGrantKeys(['bot', 'model'], ['planning', 'payment', 'mail']))
      .toEqual([CapabilityGrantKey.Model, CapabilityGrantKey.Payment, CapabilityGrantKey.Planning, CapabilityGrantKey.Bot])
    const project = ajv.compile(ViableProjectFieldsSchema)
    expect(project({ capabilities: { grants: [CapabilityGrantKey.Planning, CapabilityGrantKey.Bot], by: 'agent' } })).toBe(true)
    const ref: StackRef = { id: 'owlmeans-fullstack-ts', case: 'web', grants: [CapabilityGrantKey.Planning] }
    expect(JSON.stringify(ref)).toBe('{"id":"owlmeans-fullstack-ts","case":"web","grants":["planning"]}')
  })

  test('the planning flag is optional: a capabilities record without it is the record it always was', () => {
    const without: StackCapabilities = { postgres: true, kv: false, queue: false, worker: false, agents: false, validation: true, marketingConsent: true }
    const staged: StackCapabilities = { ...without, planning: true, bot: true }
    expect(Object.keys(without)).not.toContain('planning')
    expect([staged.planning, staged.bot]).toEqual([true, true])
  })
})
