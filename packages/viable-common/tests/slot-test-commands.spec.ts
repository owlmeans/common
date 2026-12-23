import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { slotCommandHelper } from '../src/slot/command.js'
import {
  COMMAND_DEADLINES, DEFAULT_COMMAND_DEADLINE, SHELL_COMMAND_TIMEOUTS, SLOT_RUNTIME_CAPABILITIES, SlotCommandType,
  SlotRuntimeCapability, SlotShellCommand,
} from '../src/slot/consts.js'
import { SlotCommandPayloadSchema } from '../src/slot/schemas.js'
import { BROWSER_SESSION_LIMITS, CheckJobKind, TEST_ENV_TABLE, TEST_STACK_ON, TestEnv, TestLevel } from '../src/testing/consts.js'

/**
 * The verification surface's slot commands: added to the shell command enum with an executor
 * deadline and a longer caller timeout each, polled like the boot check; three capabilities a runtime
 * reports only once it implements them.
 */
const JOBS = [
  SlotShellCommand.CheckJobStart, SlotShellCommand.CheckJobStatus, SlotShellCommand.CheckJobStop,
  SlotShellCommand.TestStackUp, SlotShellCommand.TestStackStatus, SlotShellCommand.TestStackDown,
]
const BROWSER = [SlotShellCommand.BrowserOpen, SlotShellCommand.BrowserAct, SlotShellCommand.BrowserClose]

describe('viable-common - slot test commands', () => {
  test('the wire values', () => {
    expect([...JOBS, ...BROWSER] as string[]).toEqual([
      'checkJobStart', 'checkJobStatus', 'checkJobStop', 'testStackUp', 'testStackStatus', 'testStackDown',
      'browserOpen', 'browserAct', 'browserClose',
    ])
    expect(Object.values(SlotShellCommand).slice(-9)).toEqual([...JOBS, ...BROWSER])
  })

  test('every one has an executor deadline and a longer caller timeout', () => {
    for (const command of [...JOBS, ...BROWSER]) {
      expect(COMMAND_DEADLINES[command]).toBeGreaterThan(0)
      expect(SHELL_COMMAND_TIMEOUTS[command]).toBeGreaterThan(COMMAND_DEADLINES[command])
      expect(slotCommandHelper.commandDeadline(SlotCommandType.Shell, command)).toBe(COMMAND_DEADLINES[command])
      expect(slotCommandHelper.commandTimeout(SlotCommandType.Shell, command)).toBe(SHELL_COMMAND_TIMEOUTS[command])
    }
  })

  test('jobs start, read and stop quickly — the job itself is bounded by its own deadlineAt', () => {
    for (const command of JOBS) expect(COMMAND_DEADLINES[command]).toBeLessThanOrEqual(DEFAULT_COMMAND_DEADLINE)
    expect(COMMAND_DEADLINES[SlotShellCommand.CheckJobStatus]).toBeLessThan(COMMAND_DEADLINES[SlotShellCommand.CheckJobStart])
    expect(COMMAND_DEADLINES[SlotShellCommand.BrowserOpen]).toBe(60_000)
    expect(COMMAND_DEADLINES[SlotShellCommand.BrowserAct]).toBe(45_000)
    expect(COMMAND_DEADLINES[SlotShellCommand.BrowserClose]).toBe(15_000)
    expect(COMMAND_DEADLINES[SlotShellCommand.BrowserAct]).toBeGreaterThan(BROWSER_SESSION_LIMITS.waitMs)
  })

  test('the capabilities exist, and a runtime of this version still reports only what it answers', () => {
    expect([SlotRuntimeCapability.Tests, SlotRuntimeCapability.Browser, SlotRuntimeCapability.Diagnostics] as string[])
      .toEqual(['tests', 'browser', 'diagnostics'])
    expect([...SLOT_RUNTIME_CAPABILITIES] as string[]).toEqual(['apps', 'restart-app', 'structure', 'site'])
  })

  test('the payload schema carries the new commands', () => {
    const validate = new Ajv({ allErrors: true, strict: false }).compile(SlotCommandPayloadSchema)
    for (const command of [...JOBS, ...BROWSER]) {
      expect(validate({ type: SlotCommandType.Shell, command, args: {} })).toBe(true)
    }
  })

  test('a check job kind is a test level or diagnostics', () => {
    expect(Object.values(CheckJobKind)).toEqual([...Object.values(TestLevel), 'diagnostics'] as CheckJobKind[])
  })

  test('the test environment: nine provider-neutral names, each with the levels that receive it', () => {
    expect(Object.values(TestEnv) as string[]).toEqual([
      'VIABLE_MODEL_URL', 'VIABLE_MODEL_KEY', 'VIABLE_TEST_APPS', 'VIABLE_TEST_PROBE_TICKET', 'VIABLE_TEST_IDENTITIES',
      'VIABLE_TEST_DB_SCHEMA', 'VIABLE_TEST_ARTIFACTS', 'VIABLE_CHROMIUM_ARGS', 'VIABLE_TEST_STACK',
    ])
    expect(TEST_ENV_TABLE.map(entry => entry.name)).toEqual(Object.values(TestEnv))
    for (const entry of TEST_ENV_TABLE) {
      expect(entry.levels.length).toBeGreaterThan(0)
      expect(entry.levels.every(level => Object.values(TestLevel).includes(level))).toBe(true)
    }
  })

  test('the test stack marker: every stacked level, one value', () => {
    expect(TEST_ENV_TABLE.find(entry => entry.name === TestEnv.Stack)?.levels).toEqual([TestLevel.Integration, TestLevel.E2e])
    expect(TEST_STACK_ON).toBe('1')
  })

  test('the sign-in identities: integration and e2e — `kit.api.signedIn` signs a persona in at integration too', () => {
    expect(TEST_ENV_TABLE.find(entry => entry.name === TestEnv.Identities)?.levels).toEqual([TestLevel.Integration, TestLevel.E2e])
    expect(TEST_ENV_TABLE.find(entry => entry.name === TestEnv.ChromiumArgs)?.levels).toEqual([TestLevel.E2e])
  })
})
