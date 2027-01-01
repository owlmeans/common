import { DATABASE_APP_SCHEMA, TEST_SCHEMA_PREFIX } from './consts.js'
import { DATABASE_REFUSED, TEST_SCHEMA_NAME } from './database/consts.local.js'
import type { SlotDatabaseHelper } from './database/types.js'

/** See {@link SlotDatabaseHelper}. */
export const createSlotDatabaseHelper = (): SlotDatabaseHelper => {
  const testSchemaOf: SlotDatabaseHelper['testSchemaOf'] = level => `${TEST_SCHEMA_PREFIX}${level}`

  const isTest: SlotDatabaseHelper['isTest'] = schema => TEST_SCHEMA_NAME.test(schema)

  const repairable: SlotDatabaseHelper['repairable'] = schema => schema === DATABASE_APP_SCHEMA || isTest(schema)

  const refusedBy: SlotDatabaseHelper['refusedBy'] = reason => DATABASE_REFUSED.test(reason)

  return { testSchemaOf, isTest, repairable, refusedBy }
}

export const slotDatabaseHelper = createSlotDatabaseHelper()
