import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import {
  APP_BLUEPRINTS_EXTRA_MAX, appBlueprintsHelper, AppBlueprintsSchema, viableWorkHelper, ViableProjectFieldsSchema, ViableSpecCardFieldsSchema,
  ViableTaskFieldsSchema, VIABLE_SPEC_CARD_TYPE, VIABLE_TASK_TYPE,
} from '../src/index.js'
import type { AppBlueprintsEntry, BlueprintPick } from '../src/index.js'

const inventory = { blueprint: 'work-management', case: 'inventory' }
const entry = (app: string, patch: Partial<AppBlueprintsEntry> = {}): AppBlueprintsEntry => ({ app, by: 'model', ...patch })

describe('appBlueprintsHelper', () => {
  test('the nearest level naming an app wins as a whole', () => {
    const project = { appBlueprints: [entry('warehouse', { own: inventory, extra: [{ blueprint: 'scalable' }] }), entry('admin', { extra: [{ blueprint: 'game' }] })] }
    const card = { appBlueprints: [entry('warehouse', { extra: [{ blueprint: 'ai-agent' }] })] }
    const found = appBlueprintsHelper.inForce([card, null, {}, project])

    expect(found.map(one => one.app)).toEqual(['admin', 'warehouse'])
    expect(found[1]!.own).toBeUndefined()
    expect(found[1]!.extra).toEqual([{ blueprint: 'ai-agent' }])
  })

  test('an empty entry takes back what an outer level says', () => {
    const project = { appBlueprints: [entry('warehouse', { own: inventory })] }
    const found = appBlueprintsHelper.inForce([{ appBlueprints: [entry('warehouse', { by: 'person' })] }, project])

    expect(found).toHaveLength(1)
    expect(appBlueprintsHelper.refOf(found)).toEqual([])
    expect(appBlueprintsHelper.hashOf(found)).toBe('')
  })

  test('a reference holds keys only', () => {
    expect(appBlueprintsHelper.refOf([entry('b', { own: inventory, why: 'stock', at: 'now' }), entry('a', { extra: [{ blueprint: 'game', case: 'casual' }] })]))
      .toEqual([{ app: 'a', extra: [{ blueprint: 'game', case: 'casual' }] }, { app: 'b', own: inventory }])
  })

  test('normalize keeps what holds by itself', () => {
    const web = { blueprint: 'web' }
    const [one, two, ...rest] = appBlueprintsHelper.normalize([
      entry('main', { own: web, extra: [web, { blueprint: 'game' }, { blueprint: 'game' }, { blueprint: 'scalable' }, { blueprint: 'ai-agent' }] }),
      entry('shop', { own: inventory, extra: [inventory, web] }),
      entry('shop', { own: web }),
      entry('gone', { own: inventory }),
    ], { apps: ['main', 'shop'], project: web })

    expect(rest).toEqual([])
    expect(one!.own).toBeUndefined()
    expect(one!.extra).toEqual([{ blueprint: 'game' }, { blueprint: 'scalable' }])
    expect(one!.extra!.length).toBe(APP_BLUEPRINTS_EXTRA_MAX)
    expect(two).toEqual(entry('shop', { own: inventory, extra: [web] }))
  })

  test('two cases of one blueprint are two picks', () => {
    const crm = { blueprint: 'work-management', case: 'crm' }
    expect(appBlueprintsHelper.samePick(inventory, crm)).toBe(false)
    expect(appBlueprintsHelper.normalize([entry('sales', { own: crm })], { project: inventory })[0]!.own).toEqual(crm)
  })

  test('the same bot in another messenger is another bot', () => {
    const bot = (...botPlatforms: string[]) => ({ blueprint: 'bot', case: 'support', ...(botPlatforms.length > 0 ? { botPlatforms } : {}) })
    const ownOf = (own: BlueprintPick, project: BlueprintPick) => appBlueprintsHelper.normalize([entry('desk', { own })], { project })[0]!.own

    expect(ownOf(bot('telegram'), bot('whatsapp'))).toEqual(bot('telegram'))
    expect(ownOf(bot('telegram', 'whatsapp'), bot('whatsapp'))).toEqual(bot('telegram', 'whatsapp'))
    expect([ownOf(bot('whatsapp'), bot('whatsapp', 'telegram')), ownOf(bot(), bot('whatsapp')), ownOf(bot('telegram'), bot())]).toEqual([undefined, undefined, undefined])
    expect([appBlueprintsHelper.isProjects(null, bot()), appBlueprintsHelper.isProjects(bot(), null)]).toEqual([false, false])
  })

  test('the digest follows the decision, never its author, reason or order', () => {
    const one = [entry('a', { own: inventory }), entry('b', { extra: [{ blueprint: 'game' }, { blueprint: 'scalable' }] })]
    const same = [entry('b', { by: 'person', why: 'x', extra: [{ blueprint: 'scalable' }, { blueprint: 'game' }] }), entry('a', { own: inventory, at: 'y' })]

    expect(appBlueprintsHelper.hashOf(same)).toBe(appBlueprintsHelper.hashOf(one))
    expect(appBlueprintsHelper.hashOf([one[0]!])).not.toBe(appBlueprintsHelper.hashOf(one))
    expect(appBlueprintsHelper.hashOf([entry('a', { own: { blueprint: 'work-management', case: 'crm' } })])).not.toBe(appBlueprintsHelper.hashOf([one[0]!]))
    for (const none of [undefined, null, []]) expect(appBlueprintsHelper.hashOf(none)).toBe('')
  })

  test('renaming an app carries its entry, removing it drops it', () => {
    const entries = [entry('shop', { own: inventory }), entry('admin')]
    expect(appBlueprintsHelper.rename(entries, 'shop', 'store').map(one => one.app)).toEqual(['store', 'admin'])
    expect(appBlueprintsHelper.rename(entries, 'shop').map(one => one.app)).toEqual(['admin'])
  })
})

describe('the fields', () => {
  const ajv = new Ajv({ strict: false })
  const entries = [entry('warehouse', { own: inventory, extra: [{ blueprint: 'bot', botPlatforms: ['telegram'] }], why: 'stock', at: '2026-12-26T00:00:00.000Z' })]

  test('the schema is closed and bounded', () => {
    const valid = ajv.compile(AppBlueprintsSchema)
    expect(valid(entries)).toBe(true)
    expect(valid([entry('x')])).toBe(false)
    expect(valid([{ ...entry('shop'), other: 1 }])).toBe(false)
    expect(valid([entry('shop', { extra: ['web', 'game', 'scalable'].map(blueprint => ({ blueprint })) })])).toBe(false)
  })

  test('the project card and the designed work cards carry them, a task does not', () => {
    for (const schema of [ViableProjectFieldsSchema, ViableSpecCardFieldsSchema]) {
      const valid = ajv.compile(schema)
      expect(valid({ appBlueprints: entries })).toBe(true)
      expect(valid({ appBlueprints: null })).toBe(true)
      expect(valid({})).toBe(true)
    }
    expect(ajv.compile(ViableTaskFieldsSchema)({ appBlueprints: entries })).toBe(false)
    expect(viableWorkHelper.fieldsFor(VIABLE_SPEC_CARD_TYPE, { appBlueprints: entries })).toEqual({ appBlueprints: entries } as never)
    expect(viableWorkHelper.fieldsFor(VIABLE_TASK_TYPE, { appBlueprints: entries })).toEqual({} as never)
  })
})
