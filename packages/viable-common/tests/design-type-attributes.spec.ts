import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { ProjectArea } from '../src/areas/consts.js'
import { WorkcardDesignSchema, workcardDesignHelper } from '../src/design/index.js'
import type { WorkcardDesign, WorkcardDesignType, WorkcardDesignTypeAttribute } from '../src/design/index.js'

const validate = new Ajv({ allErrors: true, strict: false }).compile(WorkcardDesignSchema)

const TYPE: WorkcardDesignType = {
  path: 'sources/common/src/types/task.ts', entity: 'Task', purpose: 'A piece of work.', components: ['TaskForm'],
}

const design = (types: unknown[]): WorkcardDesign => workcardDesignHelper.emptyWorkcardDesign({
  code: 'US-ATTR1', narrative: 'A member sets a due date on a task.', area: ProjectArea.User,
  provenance: { designedAt: '2026-12-11T10:00:00.000Z', narrativeHash: '', projectHash: '', registryHash: '', paths: [] },
  types: types as WorkcardDesignType[],
})

/**
 * The shape `system` step says which attributes a story adds to a shared type (`WorkcardDesignType.attributes`),
 * so the type catalogue grows with the stories again. Optional: every design written before it stays valid.
 */
describe('viable-common — the attributes a story adds to a shared type', () => {
  test('a type without attributes is the type it always was', () => {
    expect(validate(design([TYPE]))).toBe(true)
    expect(Object.keys(TYPE)).not.toContain('attributes')
    expect(workcardDesignHelper.designDigest(design([TYPE]))).not.toContain('attributes')
  })

  test('a type records name, type, and an optional mandatory flag and note per attribute', () => {
    const attributes: WorkcardDesignTypeAttribute[] = [
      { name: 'dueDate', type: 'date', mandatory: true, note: 'When the task is due.' },
      { name: 'priority', type: 'one of low | normal | high' },
    ]
    expect(validate(design([{ ...TYPE, attributes }]))).toBe(true)
    expect(validate(design([{ ...TYPE, attributes: [] }]))).toBe(true)
    expect(validate(design([{ ...TYPE, attributes: null }]))).toBe(true)
  })

  test('an attribute without a name or a type, or with a key the shape does not know, is refused', () => {
    expect(validate(design([{ ...TYPE, attributes: [{ type: 'date' }] }]))).toBe(false)
    expect(validate(design([{ ...TYPE, attributes: [{ name: 'dueDate' }] }]))).toBe(false)
    expect(validate(design([{ ...TYPE, attributes: [{ name: 'dueDate', type: 'date', default: 'today' }] }]))).toBe(false)
    expect(validate(design([{ ...TYPE, attributes: [{ name: 'dueDate', type: 'date', mandatory: 'yes' }] }]))).toBe(false)
  })
})
