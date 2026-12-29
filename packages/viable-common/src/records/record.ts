import { RECORD_CATEGORY, RECORD_KEY_MAX, RECORD_KINDS, RecordKind, TestRecordState } from './consts.js'
import type { RecordHelper } from './record/types.js'
import type { EntityRecord, LayoutRecord, ProjectRecord, ScreenRecord, TestRecord } from './types.js'

export const createRecordHelper = (): RecordHelper => {
  const keyOf: RecordHelper['keyOf'] = name => name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+|-+$/g, '')
    .slice(0, RECORD_KEY_MAX)
    .replace(/-+$/, '')

  const titleOf: RecordHelper['titleOf'] = (record: ProjectRecord) => 'title' in record ? record.title : record.name

  const kindOf: RecordHelper['kindOf'] = category => RECORD_KINDS.find(kind => RECORD_CATEGORY[kind] === category) ?? null

  const hintOf = (kind: RecordKind, record: ProjectRecord): string => {
    switch (kind) {
      case RecordKind.Entity: return (record as EntityRecord).attributes.map(attribute => attribute.name).join(', ')
      case RecordKind.Screen: {
        const screen = record as ScreenRecord
        return [`${screen.app}/${screen.area}`, screen.route, screen.path].filter(part => part != null).join(' ')
      }
      case RecordKind.Layout: return (record as LayoutRecord).pattern
      case RecordKind.Test: {
        const test = record as TestRecord
        return [test.level, test.file].filter(part => part != null).join(' ')
      }
    }
  }

  const indexOf: RecordHelper['indexOf'] = (kind, record) => {
    const hint = hintOf(kind, record)
    return { kind, key: record.key, title: titleOf(record), state: record.state, ...(hint !== '' ? { hint } : {}) }
  }

  const edited: RecordHelper['edited'] = (kind, stored, next) => {
    if (kind !== RecordKind.Test || stored == null) return next
    const [was, now] = [stored as TestRecord, next as TestRecord]
    const same = was.scenario === now.scenario && was.level === now.level && was.app === now.app
      && JSON.stringify(was.covers) === JSON.stringify(now.covers)

    return { ...now, state: same ? was.state : TestRecordState.Planned } as typeof next
  }

  return { keyOf, titleOf, kindOf, indexOf, edited }
}

export const recordHelper = createRecordHelper()
