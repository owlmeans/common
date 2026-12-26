import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { CapabilityGrantKey } from '../src/stack/index.js'
import type { StackCapabilities } from '../src/stack/index.js'
import {
  WORKCARD_CAPABILITY_GRANTED, WORKCARD_CAPABILITY_NEEDS_MAX, WORKCARD_CAPABILITY_STATUSES, WorkcardDesignCapabilitiesSchema,
  workcardCapabilitiesHelper,
} from '../src/design/index.js'
import type { WorkcardCapabilityNeed, WorkcardDesignCapabilities } from '../src/design/index.js'

const ajv = new Ajv({ allErrors: true, strict: false })

const need = (key: string, kind: WorkcardCapabilityNeed['kind'] = 'library'): WorkcardCapabilityNeed =>
  ({ key, kind, side: 'backend', quote: `the card says ${key}`, purpose: `Serve ${key}.` })

describe('viable-common — the A3 grant contract', () => {
  test('the five new grant keys are wire values a design block accepts', () => {
    const block = ajv.compile(WorkcardDesignCapabilitiesSchema)
    for (const key of [
      CapabilityGrantKey.Files, CapabilityGrantKey.Integration, CapabilityGrantKey.MachineAuth,
      CapabilityGrantKey.PublicDocument, CapabilityGrantKey.Payment, CapabilityGrantKey.Documents,
    ]) {
      const capabilities: WorkcardDesignCapabilities = {
        needs: [need(key, key)],
        grants: [{ need: key, source: 'stack', capability: key, packages: [], status: 'planned' }],
      }
      expect({ key, valid: block(capabilities) }).toEqual({ key, valid: true })
    }
    expect([CapabilityGrantKey.MachineAuth, CapabilityGrantKey.PublicDocument]).toEqual(['machine-auth', 'public-document'] as CapabilityGrantKey[])
  })

  test('the new stack flags are optional: a capabilities record without them is the record it always was', () => {
    const without: StackCapabilities = { postgres: true, kv: false, queue: false, worker: false, agents: false, validation: true, marketingConsent: true }
    const granted: StackCapabilities = { ...without, files: true, integration: true, machineAuth: true, publicDocument: true, payment: true, documents: true }
    expect(Object.keys(without)).not.toContain('files')
    expect(granted.payment).toBe(true)
  })

  test('blocked is a status: in the schema enum, never counted as given', () => {
    expect(WORKCARD_CAPABILITY_STATUSES).toEqual(['planned', 'researching', 'installed', 'blocked', 'refused'])
    expect(WORKCARD_CAPABILITY_GRANTED).not.toContain('blocked')
    const block = ajv.compile(WorkcardDesignCapabilitiesSchema)
    expect(block({ needs: [need('mail')], grants: [{ need: 'mail', source: 'npm', packages: [], status: 'blocked', reason: 'Nothing fits yet.' }] })).toBe(true)
    const holder = { capabilities: { needs: [], grants: [{ need: 'q', source: 'stack' as const, capability: CapabilityGrantKey.Queue, packages: [], status: 'blocked' as const }] } }
    expect(workcardCapabilitiesHelper.grantKeysOf(holder)).toEqual([])
  })

  test('a need is blocked while a blocked grant is open and nothing meets it; refused stays the person\'s acceptance', () => {
    const capabilities: WorkcardDesignCapabilities = {
      needs: [need('mail'), need('pdf'), need('calendar'), need('ocr'), need('chart')],
      grants: [
        { need: 'mail', source: 'npm', packages: [], status: 'blocked', reason: 'No vetted package fits.' },
        { need: 'pdf', source: 'npm', packages: [], status: 'blocked' },
        { need: 'pdf', source: 'npm', packages: [{ name: 'pdf-lib', side: 'backend' }], status: 'installed' },
        { need: 'calendar', source: 'npm', packages: [], status: 'refused', reason: 'The person accepted going without.' },
        { need: 'ocr', source: 'npm', packages: [], status: 'researching' },
      ],
    }
    expect(workcardCapabilitiesHelper.blockedNeedsOf({ capabilities }).map(item => item.key)).toEqual(['mail'])
    expect(workcardCapabilitiesHelper.refusedNeedsOf({ capabilities }).map(item => item.key)).toEqual(['calendar'])
    expect(workcardCapabilitiesHelper.blockedNeedsOf(null)).toEqual([])
  })

  test('the needs clamp is deprecated, its value kept', () => {
    expect(WORKCARD_CAPABILITY_NEEDS_MAX).toBe(4)
  })
})
