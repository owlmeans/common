import { describe, expect, test } from 'bun:test'
import { IntrinsicStatus, statusHelper } from '@owlmeans/planning'
import {
  VIABLE_E2E_DEFAULT, VIABLE_TEST_FROM_STATUSES, VIABLE_TEST_PHASE_OF, VIABLE_TEST_START_TRANSITIONS, VIABLE_WORK_LANE_OF,
  VIABLE_WORKCARD_FLOW_SCHEMA, ViableTestPhase, ViableTone, ViableWorkcardStatus, ViableWorkcardTransition, ViableWorkLane,
  ViableWorkcardFieldsSchema, ViableProjectFieldsSchema, viableWorkHelper, workVerificationHelper,
} from '../src/planning/index.js'
import * as root from '../src/index.js'
import Ajv from 'ajv'

const { Planned, InDesign, InProgress, FixingGaps, Completed, Failed, Developed, InTesting, Gaps, Designed } = ViableWorkcardStatus
const T = ViableWorkcardTransition
const flow = VIABLE_WORKCARD_FLOW_SCHEMA

describe('viable-common — the verify stage of the work flow', () => {
  test('three statuses with their wire keys, intrinsic states, tones and lanes', () => {
    expect([Developed, InTesting, Gaps] as string[]).toEqual(['developed', 'in-testing', 'gaps'])
    expect([Developed, InTesting, Gaps].map(status => statusHelper.intrinsicOf(flow, status)))
      .toEqual([IntrinsicStatus.Planned, IntrinsicStatus.InProgress, IntrinsicStatus.Planned])
    expect([Developed, InTesting, Gaps].map(status => statusHelper.statusDefinitionOf(flow, status)?.tone))
      .toEqual([ViableTone.Teal, ViableTone.Teal, ViableTone.Orange])
    expect([Developed, InTesting, Gaps].map(status => VIABLE_WORK_LANE_OF[status]))
      .toEqual([ViableWorkLane.Developed, ViableWorkLane.Testing, ViableWorkLane.Gaps])
    expect([ViableWorkLane.Developed, ViableWorkLane.Testing, ViableWorkLane.Gaps] as string[]).toEqual(['developed', 'testing', 'gaps'])
    expect(flow.version).toBe(1)
  })

  test('fixing-gaps: its wire key, in progress like a development, one lane and one tone with it', () => {
    expect(FixingGaps as string).toBe('fixing-gaps')
    expect(statusHelper.intrinsicOf(flow, FixingGaps)).toBe(IntrinsicStatus.InProgress)
    expect(statusHelper.statusDefinitionOf(flow, FixingGaps)?.tone).toBe(ViableTone.Yellow)
    expect(VIABLE_WORK_LANE_OF[FixingGaps]).toBe(VIABLE_WORK_LANE_OF[InProgress])
    expect(viableWorkHelper.isRunning(FixingGaps)).toBe(true)
    expect(viableWorkHelper.isTestStage(FixingGaps)).toBe(false)
    expect(viableWorkHelper.isFailed(FixingGaps)).toBe(false)
  })

  test('eight new transitions with their wire names', () => {
    expect([T.Test, T.WriteTests, T.RunTests, T.Explore, T.FinishTests, T.Park, T.Restore, T.Accept] as string[]).toEqual([
      'test', 'write-tests', 'run-tests', 'explore', 'finish-tests', 'park', 'restore', 'accept',
    ])
    expect([...VIABLE_TEST_START_TRANSITIONS]).toEqual([T.WriteTests, T.RunTests, T.Explore])
    expect([...VIABLE_TEST_FROM_STATUSES]).toEqual([Developed, Completed, Gaps])
  })

  test('the development hands over to the test stage, which ends complete, developed or gaps', () => {
    expect(statusHelper.ruleOf(flow, T.Test, InProgress)?.to).toBe(InTesting)
    expect(statusHelper.ruleOf(flow, T.Complete, InTesting)?.to).toBe(Completed)
    expect(statusHelper.ruleOf(flow, T.FinishTests, InTesting)?.to).toBe(Developed)
    // Develop only: the development ends built, its tests left to the person (F5b-28).
    expect(statusHelper.ruleOf(flow, T.FinishTests, InProgress)?.to).toBe(Developed)
    expect(statusHelper.ruleOf(flow, T.Park, InTesting)?.to).toBe(Gaps)
    expect(statusHelper.ruleOf(flow, T.Park, InProgress)?.to).toBe(Gaps)
    // A built card with an open gap in its document is a card with gaps, not one waiting for tests — the platform's move.
    expect(statusHelper.ruleOf(flow, T.Park, Developed)).toMatchObject({ to: Gaps })
    expect(statusHelper.ruleOf(flow, T.Park, Developed)?.explicit).not.toBe(true)
    // A test run's stop returns the card to built; a developed card's Start continues its tests.
    expect(statusHelper.ruleOf(flow, T.Reset, InTesting)?.to).toBe(Developed)
    expect(statusHelper.ruleOf(flow, T.Start, Developed)?.to).toBe(InTesting)
  })

  test('a gaps card leaves by Fix gaps, a Start, a Design or Accept gaps; a completed card takes the test starts', () => {
    expect(statusHelper.ruleOf(flow, T.Restore, Gaps)?.to).toBe(FixingGaps)
    expect(statusHelper.ruleOf(flow, T.Start, Gaps)?.to).toBe(InProgress)
    expect(statusHelper.ruleOf(flow, T.StartDesign, Gaps)?.to).toBe(InDesign)
    expect(statusHelper.ruleOf(flow, T.Accept, Gaps)?.to).toBe(Completed)
    for (const transition of VIABLE_TEST_START_TRANSITIONS) {
      for (const from of [Developed, Completed, Gaps]) expect(statusHelper.ruleOf(flow, transition, from)?.to).toBe(InTesting)
      for (const from of [Planned, Designed, InProgress, FixingGaps, Failed, InTesting]) expect(statusHelper.canTransit(flow, transition, from)).toBe(false)
    }
  })

  test('a restoration hands over to the tests, completes, parks, fails or stops', () => {
    expect([T.Test, T.Complete, T.FinishTests, T.Park, T.Fail, T.Reset].map(name => statusHelper.ruleOf(flow, name, FixingGaps)?.to))
      .toEqual([InTesting, Completed, Developed, Gaps, Failed, Gaps])
    // Nothing starts on a card its run holds.
    for (const name of [T.Start, T.StartDesign, T.Design, T.Rebuild, T.Restore, T.Accept]) {
      expect(statusHelper.canTransit(flow, name, FixingGaps)).toBe(false)
    }
  })

  test('traits: in-testing runs; developed is built (nothing but its tests); gaps reads failed, never retyped', () => {
    expect(viableWorkHelper.isRunning(InTesting)).toBe(true)
    expect(viableWorkHelper.isTestStage(InTesting)).toBe(true)
    expect(viableWorkHelper.isTestStage(Developed)).toBe(true)
    expect(viableWorkHelper.isTestStage(Gaps)).toBe(false)
    expect(viableWorkHelper.isRunning(Developed)).toBe(false)
    for (const check of [viableWorkHelper.isDeletable, viableWorkHelper.isSelectable, viableWorkHelper.isTextEditable, viableWorkHelper.isRetypable]) {
      expect(check(Developed)).toBe(false)
      expect(check(InTesting)).toBe(false)
    }
    expect(viableWorkHelper.isFailed(Gaps)).toBe(true)
    expect(viableWorkHelper.isDeletable(Gaps)).toBe(true)
    expect(viableWorkHelper.isSelectable(Gaps)).toBe(true)
    expect(viableWorkHelper.isTextEditable(Gaps)).toBe(true)
    expect(viableWorkHelper.isRetypable(Gaps)).toBe(false)
    expect(viableWorkHelper.needsDesign(Gaps, true)).toBe(false)
  })

  test('the verification reading: e2e on by default, the project default, the card\'s own; testFrom; phase', () => {
    expect(VIABLE_E2E_DEFAULT).toBe(true)
    expect(workVerificationHelper.e2eOf()).toBe(true)
    expect(workVerificationHelper.e2eOf({ fields: {} }, { fields: { verification: { e2e: false } } })).toBe(false)
    expect(workVerificationHelper.e2eOf({ fields: { e2e: true } }, { fields: { verification: { e2e: false } } })).toBe(true)
    expect(workVerificationHelper.e2eOf({ fields: { e2e: false } })).toBe(false)
    expect(workVerificationHelper.testFromOf(Developed)).toBe(Developed)
    expect(workVerificationHelper.testFromOf(Gaps)).toBe(Gaps)
    expect(workVerificationHelper.testFromOf(InProgress)).toBe(Developed)
    expect(workVerificationHelper.testFromOf(FixingGaps)).toBe(Developed)
    expect(workVerificationHelper.testFromOf(Failed)).toBeUndefined()
    expect(workVerificationHelper.recordedTestFromOf({ fields: { testFrom: 'completed' } })).toBe(Completed)
    expect(workVerificationHelper.recordedTestFromOf({ fields: { testFrom: 'failed' } })).toBeUndefined()
    expect(workVerificationHelper.phaseOf(T.WriteTests)).toBe(ViableTestPhase.Author)
    expect(workVerificationHelper.phaseOf(T.RunTests)).toBe(ViableTestPhase.Run)
    expect(workVerificationHelper.phaseOf(T.Explore)).toBe(ViableTestPhase.Explore)
    expect(workVerificationHelper.phaseOf(T.Start, Developed)).toBe(ViableTestPhase.Auto)
    expect(workVerificationHelper.phaseOf(T.Start, Designed)).toBeUndefined()
    expect(Object.keys(VIABLE_TEST_PHASE_OF).sort()).toEqual([T.Explore, T.RunTests, T.Start, T.WriteTests].sort())
  })

  test('the fields schemas take e2e and testFrom; the project takes its verification default', () => {
    const ajv = new Ajv({ strict: false })
    const story = ajv.compile(ViableWorkcardFieldsSchema)
    expect(story({ area: 'user', primary: false, e2e: false, testFrom: 'gaps' })).toBe(true)
    expect(story({ area: 'user', primary: false, testFrom: 'failed' })).toBe(false)
    const project = ajv.compile(ViableProjectFieldsSchema)
    expect(project({ verification: { e2e: false } })).toBe(true)
    expect(project({ verification: { other: 1 } })).toBe(false)
  })

  test('every new name is exported from the package root', () => {
    expect(root.workVerificationHelper).toBe(workVerificationHelper)
    expect(root.VIABLE_TEST_START_TRANSITIONS).toBe(VIABLE_TEST_START_TRANSITIONS)
    expect(root.ViableTestPhase.Auto).toBe(ViableTestPhase.Auto)
  })
})
