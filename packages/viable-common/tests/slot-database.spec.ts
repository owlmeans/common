import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import {
  COMMAND_TIMEOUTS, DATABASE_BACKUP_LIMITS, DATABASE_CHANGE_LIMITS, DATABASE_COMMAND_DEADLINES, DATABASE_COMMAND_TIMEOUTS,
  DATABASE_REPAIR_LIMITS, DEFAULT_DATABASE_COMMAND_DEADLINE, SlotCommandType, SlotDatabaseCommand,
} from '../src/slot/consts.js'
import { slotCommandHelper } from '../src/slot/command.js'
import { slotDatabaseHelper } from '../src/slot/database.js'
import { SlotCommandPayloadSchema } from '../src/slot/schemas.js'

/** A task's data change and the backup taken before it ride the database command type. */
describe('viable-common - slot database task commands', () => {
  test('the vocabulary keeps its wire values', () => {
    expect(Object.values(SlotDatabaseCommand))
      .toEqual([
        'databaseInfo', 'databaseQuery', 'databaseChange', 'databaseDump', 'databaseRestore',
        'databaseRepair', 'databaseReset', 'queueRead', 'queueClear',
      ])
  })

  test('inspection keeps its bounds; a change, dump and restore get their own', () => {
    expect(slotCommandHelper.commandDeadline(SlotCommandType.Database, SlotDatabaseCommand.Info)).toBe(DEFAULT_DATABASE_COMMAND_DEADLINE)
    expect(slotCommandHelper.commandDeadline(SlotCommandType.Database, SlotDatabaseCommand.Query)).toBe(30_000)
    expect(slotCommandHelper.commandTimeout(SlotCommandType.Database, SlotDatabaseCommand.Query)).toBe(COMMAND_TIMEOUTS[SlotCommandType.Database]!)
    expect(slotCommandHelper.commandDeadline(SlotCommandType.Database, SlotDatabaseCommand.Change)).toBeGreaterThanOrEqual(45_000)
    expect(slotCommandHelper.commandDeadline(SlotCommandType.Database, SlotDatabaseCommand.Dump)).toBeGreaterThanOrEqual(120_000)
    expect(slotCommandHelper.commandDeadline(SlotCommandType.Database, SlotDatabaseCommand.Restore)).toBeGreaterThanOrEqual(360_000)
  })

  test('the caller outlasts the executor for every database command', () => {
    for (const command of Object.values(SlotDatabaseCommand)) {
      expect(slotCommandHelper.commandTimeout(SlotCommandType.Database, command))
        .toBeGreaterThan(slotCommandHelper.commandDeadline(SlotCommandType.Database, command))
    }
    for (const command of Object.keys(DATABASE_COMMAND_DEADLINES) as SlotDatabaseCommand[]) {
      expect(DATABASE_COMMAND_TIMEOUTS[command]).toBe(DATABASE_COMMAND_DEADLINES[command]! + 40_000)
    }
  })

  test('the executor deadlines cover the statement timeouts they wrap', () => {
    expect(DATABASE_COMMAND_DEADLINES[SlotDatabaseCommand.Change]!).toBeGreaterThan(DATABASE_CHANGE_LIMITS.timeoutMs)
    expect(DATABASE_COMMAND_DEADLINES[SlotDatabaseCommand.Dump]!).toBeGreaterThan(DATABASE_BACKUP_LIMITS.dumpTimeoutMs)
    expect(DATABASE_COMMAND_DEADLINES[SlotDatabaseCommand.Restore]!).toBeGreaterThan(DATABASE_BACKUP_LIMITS.restoreTimeoutMs)
  })

  test('a repair and a reset have the time of their copy and of their statements', () => {
    for (const command of [SlotDatabaseCommand.Repair, SlotDatabaseCommand.Reset]) {
      expect(DATABASE_COMMAND_DEADLINES[command]!).toBeGreaterThan(2 * DATABASE_REPAIR_LIMITS.timeoutMs)
    }
  })

  test('the payload schema carries the three commands', () => {
    const validate = new Ajv({ strict: false }).compile(SlotCommandPayloadSchema)
    for (const command of [SlotDatabaseCommand.Change, SlotDatabaseCommand.Dump, SlotDatabaseCommand.Restore]) {
      expect(validate({ type: SlotCommandType.Database, command, args: {} })).toBe(true)
    }
  })
})

/** What an agent may put right in a development workload's database, and when the database is what stops a start. */
describe('viable-common - the schemas of a development workload', () => {
  test('a test copy is told apart from the preview and from everything of the platform', () => {
    expect(slotDatabaseHelper.testSchemaOf('e2e')).toBe('test_e2e')
    expect(slotDatabaseHelper.isTest('test_e2e')).toBe(true)
    for (const schema of ['app', 'test_', 'test', 'viable_ops', 'viable_before_repair', 'public', 'test_a"; drop']) {
      expect(slotDatabaseHelper.isTest(schema)).toBe(false)
    }
    expect(['app', 'test_integration', 'viable_ops', 'viable_before_repair', 'pg_catalog', ''].filter(slotDatabaseHelper.repairable))
      .toEqual(['app', 'test_integration'])
  })

  test('a refusal of the data or of a migration is known by its name, a database out of reach is none', () => {
    for (const reason of [
      'main: resource:postgres:sync:"test_e2e"."shelf": 23514 check constraint "shelf_kind_enum" of relation "shelf" is violated by some row',
      'resource:postgres:sync:cast-required:shelf.size', 'resource:postgres:sync:not-null-required:shelf.owner',
      'resource:migration-failed:shelf:0002-owner: 42703', 'resource:migration-conflict:shelf:0002-owner',
      'main exited (1) — its log ends:\nresource:postgres:constraint:foreign-key:shelf',
    ]) expect(slotDatabaseHelper.refusedBy(reason)).toBe(true)
    for (const reason of [
      'resource:postgres:connection:unreachable', 'the build failed:\nTS2339', 'port 4101 is in use', 'Initialization did not complete within 120000ms',
    ]) expect(slotDatabaseHelper.refusedBy(reason)).toBe(false)
  })
})
