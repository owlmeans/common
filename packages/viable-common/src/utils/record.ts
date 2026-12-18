import type { RecordUtils } from './record/types.js'

export const createRecordUtils = (): RecordUtils => {
  const isRecord: RecordUtils['isRecord'] = (value): value is Record<string, unknown> =>
    value != null && typeof value === 'object' && !Array.isArray(value)

  return { isRecord }
}

export const recordUtils = createRecordUtils()
