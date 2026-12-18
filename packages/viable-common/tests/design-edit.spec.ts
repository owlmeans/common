import { describe, expect, test } from 'bun:test'
import { ProjectArea } from '../src/areas/consts.js'
import { workcardDesignHelper } from '../src/design/index.js'
import type { WorkcardDesign } from '../src/design/index.js'

const design = (): WorkcardDesign => workcardDesignHelper.emptyWorkcardDesign({
  code: 'US-ABC12',
  narrative: 'A visitor books a slot.',
  area: ProjectArea.User,
  screens: [{
    name: 'booking/list/overview',
    definition: 'booking-overview',
    path: 'sources/web/src/screens/booking-overview.tsx',
    alias: 'booking-overview',
    url: '/frontoffice/booking-overview',
    parent: 'area-user',
    adopted: false,
    specs: { ux: 'the ux', ui: 'the ui' },
    components: ['BookingList'],
  }],
  components: [{
    name: 'BookingList',
    definition: 'booking-list',
    path: 'sources/web/src/components/booking-list.view.tsx',
    viewModelPath: 'sources/web/src/components/booking-list.vm.ts',
    adopted: false,
    screen: 'booking/list/overview',
    entities: ['Booking'],
    specs: { ux: 'component ux', ui: 'component ui' },
  }],
  entities: [{ name: 'Booking', description: 'A reservation', dir: 'booking' }],
})

const edited = (patch: (draft: WorkcardDesign) => void): WorkcardDesign => {
  const draft = structuredClone(design())
  patch(draft)
  return draft
}

describe('viable-common — a person\'s edit of a whole design (validateEdit)', () => {
  test('a prose edit passes and names the changed text for moderation', () => {
    const check = workcardDesignHelper.validateEdit(design(), edited(draft => { draft.screens[0]!.specs.ux = 'a calmer ux' }))
    expect(check.problems).toEqual([])
    expect(check.texts).toEqual(['a calmer ux'])
  })

  test('a renamed component its screen still lists is a new dangling reference', () => {
    const check = workcardDesignHelper.validateEdit(design(), edited(draft => { draft.components[0]!.name = 'BookingGrid' }))
    expect(check.problems).toContain('ref:component:BookingList')
  })

  test('an entity, an area and an app the project does not know are refused', () => {
    const check = workcardDesignHelper.validateEdit(design(), edited(draft => {
      draft.components[0]!.entities = ['Invoice']
      draft.area = 'warehouse'
      draft.components[0]!.app = 'billing'
    }))
    expect(check.problems).toEqual(expect.arrayContaining(['ref:entity:Invoice', 'ref:area:warehouse', 'ref:app:billing']))
  })

  test('a duplicate path, a changed code or version, and a body that is no design are refused', () => {
    expect(workcardDesignHelper.validateEdit(design(), edited(draft => {
      draft.components[0]!.path = draft.screens[0]!.path
    })).problems).toContain('path-duplicate:sources/web/src/screens/booking-overview.tsx')
    expect(workcardDesignHelper.validateEdit(design(), edited(draft => { draft.code = 'US-OTHER' })).problems).toContain('code')
    expect(workcardDesignHelper.validateEdit(design(), [1, 2]).problems).toEqual(['body'])
    expect(workcardDesignHelper.validateEdit(design(), { version: 1 }).problems[0]).toStartWith('schema:')
  })

  test('on a built card a path stays named; on an unbuilt one it may be renamed', () => {
    const renamed = edited(draft => { draft.screens[0]!.path = 'sources/web/src/screens/booking-list.tsx' })
    expect(workcardDesignHelper.validateEdit(design(), renamed).problems).toEqual([])
    expect(workcardDesignHelper.validateEdit(design(), renamed, { built: true }).problems)
      .toEqual(['path-renamed:sources/web/src/screens/booking-overview.tsx'])
  })

  test('a reference that already dangled before the edit is not held against it', () => {
    const before = edited(draft => { draft.components[0]!.entities = ['Ghost'] })
    const after = structuredClone(before)
    after.screens[0]!.specs.ui = 'new ui'
    expect(workcardDesignHelper.validateEdit(before, after).problems).toEqual([])
  })
})
