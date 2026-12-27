import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { IntrinsicStatus, makeSchemaRegistry, statusHelper, type StatusFlowSchema } from '@owlmeans/planning'
import {
  CONTAINER_SUMMARY_LIST_MAX, CONTAINER_SUMMARY_VERSION, ContainerSummarySchema, type ContainerSummary,
} from '../src/work/index.js'
import { WORKCARD_DESIGN_VERSION, WorkcardDesignSchema } from '../src/design/index.js'
import * as root from '../src/index.js'
import {
  VIABLE_DESIGN_REVISIONS_KEPT, VIABLE_FLOW_SCHEMAS, VIABLE_TYPE_SCHEMAS, VIABLE_WORK_LANE_OF, VIABLE_WORK_LANES,
  VIABLE_WORK_SLOTS, VIABLE_WORKCARD_FLOW_SCHEMA, ViableSpecCategory, ViableTone, ViableWorkcardStatus,
  ViableWorkcardTransition, ViableWorkLane, createWorkLaneHelper, viableWorkHelper, workLaneHelper,
} from '../src/planning/index.js'

const { Planned, InDesign, DesignFailed, Designed, InProgress, FixingGaps, Completed, Failed, Developed, InTesting, Gaps } = ViableWorkcardStatus
const T = ViableWorkcardTransition

/** A row of the matrix: every status refused but the ones named. */
const row = (moves: Partial<Record<ViableWorkcardStatus, ViableWorkcardStatus>>): Readonly<Record<ViableWorkcardStatus, ViableWorkcardStatus | null>> =>
  Object.fromEntries(Object.values(ViableWorkcardStatus).map(status => [status, moves[status] ?? null])) as Record<ViableWorkcardStatus, ViableWorkcardStatus | null>

/**
 * Where each transition takes a card from each status — `null` where the flow refuses it. The whole
 * matrix, so a rule added, dropped or shadowed by another rule of the same name shows here.
 */
const MATRIX: Readonly<Record<ViableWorkcardTransition, Readonly<Record<ViableWorkcardStatus, ViableWorkcardStatus | null>>>> = {
  [T.Start]: row({
    [Planned]: InDesign, [DesignFailed]: InDesign, [Designed]: InProgress, [Failed]: InProgress, [Gaps]: InProgress,
    [Developed]: InTesting,
  }),
  [T.StartDesign]: row({ [Designed]: InDesign, [Failed]: InDesign, [Gaps]: InDesign }),
  [T.Design]: row({ [Planned]: InDesign, [DesignFailed]: InDesign, [Designed]: InDesign, [Failed]: InDesign, [Gaps]: InDesign }),
  [T.FinishDesign]: row({ [InDesign]: Designed }),
  [T.Develop]: row({ [InDesign]: InProgress }),
  [T.FailDesign]: row({ [InDesign]: DesignFailed }),
  [T.Complete]: row({ [InProgress]: Completed, [FixingGaps]: Completed, [InTesting]: Completed, [Developed]: Completed }),
  [T.Fail]: row({ [InProgress]: Failed, [FixingGaps]: Failed }),
  [T.Rebuild]: row({ [Completed]: InProgress, [Gaps]: InProgress }),
  [T.Reset]: row({
    [Planned]: Planned, [DesignFailed]: Planned, [InProgress]: Designed, [Completed]: Planned, [Failed]: Planned,
    [Developed]: Planned, [Gaps]: Planned, [InTesting]: Developed, [FixingGaps]: Gaps,
  }),
  [T.Replan]: row(Object.fromEntries(Object.values(ViableWorkcardStatus).map(status => [status, Planned]))),
  [T.Test]: row({ [InProgress]: InTesting, [FixingGaps]: InTesting }),
  [T.WriteTests]: row({ [Developed]: InTesting, [Completed]: InTesting, [Gaps]: InTesting }),
  [T.RunTests]: row({ [Developed]: InTesting, [Completed]: InTesting, [Gaps]: InTesting }),
  [T.Explore]: row({ [Developed]: InTesting, [Completed]: InTesting, [Gaps]: InTesting }),
  [T.FinishTests]: row({ [InTesting]: Developed, [InProgress]: Developed, [FixingGaps]: Developed }),
  [T.Park]: row({ [InProgress]: Gaps, [FixingGaps]: Gaps, [InTesting]: Gaps, [Developed]: Gaps }),
  [T.Restore]: row({ [Gaps]: FixingGaps }),
  [T.Accept]: row({ [Gaps]: Completed }),
}

/** The moves a person is offered — every other rule is the platform's own. */
const EXPLICIT: Readonly<Record<string, readonly ViableWorkcardStatus[]>> = {
  [T.Start]: [Planned, DesignFailed, Designed, Failed, Gaps, Developed],
  [T.Design]: [Planned, DesignFailed, Designed, Failed, Gaps],
  [T.Complete]: [InProgress, InTesting, Developed],
  [T.Reset]: [DesignFailed, Failed, Completed, Developed, Gaps, InProgress, FixingGaps, InTesting],
  [T.WriteTests]: [Developed, Completed, Gaps],
  [T.RunTests]: [Developed, Completed, Gaps],
  [T.Explore]: [Developed, Completed, Gaps],
  [T.Restore]: [Gaps],
  [T.Accept]: [Gaps],
}

describe('viable-common — the work flow, rule by rule', () => {
  const flow = VIABLE_WORKCARD_FLOW_SCHEMA

  test('every (transition, status) pair resolves to the rule the plan names, or to none', () => {
    expect(Object.keys(MATRIX).sort()).toEqual(Object.values(ViableWorkcardTransition).sort())
    for (const transition of Object.values(ViableWorkcardTransition)) {
      for (const status of Object.values(ViableWorkcardStatus)) {
        const rule = statusHelper.ruleOf(flow, transition, status)
        expect({ transition, status, to: rule?.to ?? null }).toEqual({ transition, status, to: MATRIX[transition][status] })
        expect({ transition, status, can: statusHelper.canTransit(flow, transition, status) })
          .toEqual({ transition, status, can: MATRIX[transition][status] != null })
        const explicit = (EXPLICIT[transition] ?? []).includes(status)
        if (rule != null) expect({ transition, status, explicit: rule.explicit === true }).toEqual({ transition, status, explicit })
      }
    }
  })

  test('reset is never a wildcard: a designed card and a card in design cannot be reset', () => {
    expect(flow.transitions.filter(rule => rule.name === T.Reset).every(rule => rule.from !== '*')).toBe(true)
    expect(statusHelper.ruleOf(flow, T.Reset, Designed)).toBeUndefined()
    expect(statusHelper.ruleOf(flow, T.Reset, InDesign)).toBeUndefined()
    // Replan is the one wildcard, and the platform's own.
    expect(flow.transitions.filter(rule => rule.from === '*').map(rule => [rule.name, rule.explicit === true])).toEqual([[T.Replan, false]])
  })

  test('start means "go on": design first from planned and design-failed, develop from designed and failed', () => {
    expect(statusHelper.ruleOf(flow, T.Start, Planned)?.to).toBe(InDesign)
    expect(statusHelper.ruleOf(flow, T.Start, DesignFailed)?.to).toBe(InDesign)
    expect(statusHelper.ruleOf(flow, T.Start, Designed)?.to).toBe(InProgress)
    expect(statusHelper.ruleOf(flow, T.Start, Failed)?.to).toBe(InProgress)
  })

  test('a person is offered per status exactly the moves of the board', () => {
    const offered = (status: ViableWorkcardStatus): string[] =>
      statusHelper.transitionsFrom(flow, status, { explicit: true }).map(rule => rule.name)

    expect(offered(Planned)).toEqual([T.Start, T.Design])
    expect(offered(InDesign)).toEqual([])
    expect(offered(DesignFailed)).toEqual([T.Start, T.Design, T.Reset])
    expect(offered(Designed)).toEqual([T.Start, T.Design])
    expect(offered(InProgress)).toEqual([T.Complete, T.Reset])
    // A restoration's end is its run's word; a person can only stop it.
    expect(offered(FixingGaps)).toEqual([T.Reset])
    expect(offered(Completed)).toEqual([T.WriteTests, T.RunTests, T.Explore, T.Reset])
    expect(offered(Failed)).toEqual([T.Start, T.Design, T.Reset])
    expect(offered(Developed)).toEqual([T.Start, T.Complete, T.WriteTests, T.RunTests, T.Explore, T.Reset])
    expect(offered(InTesting)).toEqual([T.Complete, T.Reset])
    expect(offered(Gaps)).toEqual([T.Start, T.Design, T.WriteTests, T.RunTests, T.Explore, T.Restore, T.Accept, T.Reset])
  })

  test('a restoration leaves fixing-gaps where a development leaves in-progress; its reset returns the card to gaps', () => {
    const left = (status: ViableWorkcardStatus): Record<string, string> => Object.fromEntries(
      flow.transitions.filter(rule => Array.isArray(rule.from) && rule.from.includes(status)).map(rule => [rule.name, rule.to]))
    const { [T.Reset]: rolledBack, ...development } = left(InProgress)
    const { [T.Reset]: returned, ...restoration } = left(FixingGaps)
    expect(restoration).toEqual(development)
    expect([rolledBack, returned]).toEqual([Designed, Gaps])
  })

  test('a status the flow does not declare can always move back onto the flow', () => {
    expect(statusHelper.ruleOf(flow, T.Start, 'legacy-status')?.to).toBe(InDesign)
    expect(statusHelper.ruleOf(flow, T.Replan, 'legacy-status')?.to).toBe(Planned)
  })

  test('the design statuses carry their intrinsic state and tone; the flow version stays 1', () => {
    const tone = (status: ViableWorkcardStatus) => statusHelper.statusDefinitionOf(flow, status)?.tone
    expect(flow.version).toBe(1)
    expect([InDesign, DesignFailed, Designed].map(status => statusHelper.intrinsicOf(flow, status)))
      .toEqual([IntrinsicStatus.InProgress, IntrinsicStatus.Planned, IntrinsicStatus.Planned])
    expect([Planned, InDesign, DesignFailed, Designed, InProgress, Completed, Failed].map(tone)).toEqual([
      ViableTone.Blue, ViableTone.Violet, ViableTone.Red, ViableTone.Cyan, ViableTone.Yellow, ViableTone.Green, ViableTone.Red,
    ])
  })

  test('registers into a planning schema registry and survives the wire bundle', () => {
    const registry = makeSchemaRegistry({ version: 1, types: VIABLE_TYPE_SCHEMAS, flows: VIABLE_FLOW_SCHEMAS })
    const client = makeSchemaRegistry()
    client.load(JSON.parse(JSON.stringify(registry.bundle())))
    const loaded = client.flow(VIABLE_WORKCARD_FLOW_SCHEMA.id)

    expect(loaded.statuses.map(status => status.key)).toEqual([
      Planned, InDesign, DesignFailed, Designed, InProgress, FixingGaps, Developed, InTesting, Completed, Gaps, Failed,
    ])
    expect([...loaded.statuses.map(status => status.key)].sort()).toEqual(Object.values(ViableWorkcardStatus).sort())
    expect(statusHelper.ruleOf(loaded, T.Reset, Designed)).toBeUndefined()
    expect(statusHelper.ruleOf(loaded, T.Start, Designed)?.to).toBe(InProgress)
  })
})

describe('viable-common — the work slots of the design stage', () => {
  test('summary and run-design are revisioned JSON slots, kept like the design', () => {
    const summary = VIABLE_WORK_SLOTS.find(slot => slot.category === ViableSpecCategory.Summary)
    const runDesign = VIABLE_WORK_SLOTS.find(slot => slot.category === ViableSpecCategory.RunDesign)

    expect(summary).toEqual(expect.objectContaining({
      revisioned: true, keepRevisions: VIABLE_DESIGN_REVISIONS_KEPT, schema: ContainerSummarySchema, version: CONTAINER_SUMMARY_VERSION,
    }))
    expect(runDesign).toEqual(expect.objectContaining({
      revisioned: true, keepRevisions: VIABLE_DESIGN_REVISIONS_KEPT, schema: WorkcardDesignSchema, version: WORKCARD_DESIGN_VERSION,
    }))
    expect([ViableSpecCategory.Summary, ViableSpecCategory.RunDesign]).toEqual(['summary', 'run-design'] as ViableSpecCategory[])
  })
})

describe('viable-common — the board lanes', () => {
  test('every status has a lane; design-failed is drawn in In design, fixing-gaps in In progress; Testing holds in-testing alone', () => {
    expect(Object.keys(VIABLE_WORK_LANE_OF).sort()).toEqual(Object.values(ViableWorkcardStatus).sort())
    expect(VIABLE_WORK_LANE_OF[DesignFailed]).toBe(ViableWorkLane.InDesign)
    for (const status of [Planned, InDesign, Designed, InProgress, Developed, Completed, Gaps, Failed]) {
      expect(VIABLE_WORK_LANE_OF[status] as string).toBe(status)
    }
    expect(VIABLE_WORK_LANE_OF[FixingGaps]).toBe(ViableWorkLane.InProgress)
    expect(VIABLE_WORK_LANE_OF[Developed]).toBe(ViableWorkLane.Developed)
    expect(Object.entries(VIABLE_WORK_LANE_OF).filter(([, lane]) => lane === ViableWorkLane.Testing).map(([status]) => status))
      .toEqual([InTesting])
    expect([...VIABLE_WORK_LANES]).toEqual([
      'planned', 'in-design', 'designed', 'in-progress', 'developed', 'testing', 'completed', 'gaps', 'failed',
    ] as ViableWorkLane[])
    expect(Object.isFrozen(VIABLE_WORK_LANE_OF)).toBe(true)
  })

  test('laneOf answers a lane, and an unknown status is its own lane', () => {
    expect(workLaneHelper.laneOf(DesignFailed)).toBe(ViableWorkLane.InDesign)
    expect(workLaneHelper.laneOf(Designed)).toBe(ViableWorkLane.Designed)
    expect(workLaneHelper.laneOf('qualified')).toBe('qualified')
    expect(workLaneHelper.laneOf('toString')).toBe('toString')
  })

  test('lanesOf the work flow: nine lanes in flow order, toned by their first status, the initial one marked', () => {
    expect(workLaneHelper.lanesOf(VIABLE_WORKCARD_FLOW_SCHEMA)).toEqual([
      { lane: ViableWorkLane.Planned, statuses: [Planned], tone: ViableTone.Blue, initial: true },
      { lane: ViableWorkLane.InDesign, statuses: [InDesign, DesignFailed], tone: ViableTone.Violet, initial: false },
      { lane: ViableWorkLane.Designed, statuses: [Designed], tone: ViableTone.Cyan, initial: false },
      { lane: ViableWorkLane.InProgress, statuses: [InProgress, FixingGaps], tone: ViableTone.Yellow, initial: false },
      { lane: ViableWorkLane.Developed, statuses: [Developed], tone: ViableTone.Teal, initial: false },
      { lane: ViableWorkLane.Testing, statuses: [InTesting], tone: ViableTone.Teal, initial: false },
      { lane: ViableWorkLane.Completed, statuses: [Completed], tone: ViableTone.Green, initial: false },
      { lane: ViableWorkLane.Gaps, statuses: [Gaps], tone: ViableTone.Orange, initial: false },
      { lane: ViableWorkLane.Failed, statuses: [Failed], tone: ViableTone.Red, initial: false },
    ])
    expect(workLaneHelper.lanesOf(VIABLE_WORKCARD_FLOW_SCHEMA).map(lane => lane.lane)).toEqual([...VIABLE_WORK_LANES])
  })

  test('lanesOf another flow: one lane per status, a tone only where the status has one', () => {
    const kit: StatusFlowSchema = {
      id: 'kit:lead', version: 1, transitions: [],
      statuses: [
        { key: 'new', intrinsic: IntrinsicStatus.Planned, initial: true },
        { key: 'qualified', intrinsic: IntrinsicStatus.InProgress, tone: 'amber' },
      ],
    }
    expect(createWorkLaneHelper().lanesOf(kit)).toEqual([
      { lane: 'new', statuses: ['new'], initial: true },
      { lane: 'qualified', statuses: ['qualified'], tone: 'amber', initial: false },
    ])
  })
})

describe('viable-common — what each work status admits', () => {
  const row = (status: string) => [
    viableWorkHelper.isRunning(status), viableWorkHelper.isDesignStage(status), viableWorkHelper.isFailed(status),
    viableWorkHelper.isDeletable(status), viableWorkHelper.isRetypable(status), viableWorkHelper.isSelectable(status),
    viableWorkHelper.isTextEditable(status),
  ]

  test('the plan\'s action table, status by status', () => {
    //                          running designStage failed deletable retypable selectable textEditable
    expect(row(Planned)).toEqual([false, false, false, true, true, true, true])
    expect(row(InDesign)).toEqual([true, true, false, false, false, false, false])
    expect(row(DesignFailed)).toEqual([false, true, true, true, true, true, true])
    expect(row(Designed)).toEqual([false, true, false, true, false, true, true])
    expect(row(InProgress)).toEqual([true, false, false, false, false, false, false])
    // A Fix gaps run holds the card exactly as a development does.
    expect(row(FixingGaps)).toEqual(row(InProgress))
    expect(row(Completed)).toEqual([false, false, false, false, false, false, false])
    expect(row(Failed)).toEqual([false, false, true, true, true, true, true])
  })

  test('a status of another flow, or none, admits nothing', () => {
    for (const status of ['qualified', 'constructor', '', null, undefined]) {
      expect(row(status as string)).toEqual([false, false, false, false, false, false, false])
    }
  })

  test('a start needs design from planned and design-failed, and from failed only without a design', () => {
    expect(viableWorkHelper.needsDesign(Planned, true)).toBe(true)
    expect(viableWorkHelper.needsDesign(DesignFailed, true)).toBe(true)
    expect(viableWorkHelper.needsDesign(Failed, false)).toBe(true)
    expect(viableWorkHelper.needsDesign(Failed, true)).toBe(false)
    expect(viableWorkHelper.needsDesign(Designed, false)).toBe(false)
    for (const status of [InDesign, InProgress, FixingGaps, Completed, null, undefined]) {
      expect(viableWorkHelper.needsDesign(status, false)).toBe(false)
    }
  })
})

describe('viable-common — a container\'s summary', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  const validate = ajv.compile(ContainerSummarySchema)
  const summary = (): ContainerSummary => ({
    version: CONTAINER_SUMMARY_VERSION,
    children: [
      { code: 'US-AAAA1', type: 'viable:user-story', title: 'A visitor books a slot.', summary: 'The booking form.' },
      { code: 'FEAT-BBBB2', type: 'viable:feature', title: 'Invoices', summary: 'Invoices for every booking.' },
    ],
    integration: [{ id: 'i-1', text: 'A booking issues its invoice.', codes: ['US-AAAA1', 'FEAT-BBBB2'] }],
  })

  test('accepts a summary at design, and one aligned by development', () => {
    expect(CONTAINER_SUMMARY_VERSION).toBe(1)
    expect(validate(summary())).toBe(true)
    expect(validate({
      ...summary(), revisedAt: '2026-11-29T10:00:00.000Z',
      integration: [{ id: 'i-1', text: 'A booking issues its invoice.', codes: ['US-AAAA1'], met: false, note: 'No invoice on cancel.' }],
    })).toBe(true)
    expect(validate({ version: 1, children: [], integration: [] })).toBe(true)
  })

  test('refuses a missing list, an unknown field, an empty text and an oversized list', () => {
    const { integration: _integration, ...noIntegration } = summary()
    expect(validate(noIntegration)).toBe(false)
    expect(validate({ ...summary(), extra: true })).toBe(false)
    expect(validate({ ...summary(), integration: [{ id: 'i-1', text: '', codes: [] }] })).toBe(false)
    expect(validate({ ...summary(), children: [{ code: 'US-1', type: 'viable:user-story', title: 'x' }] })).toBe(false)
    expect(validate({
      ...summary(), children: Array.from({ length: CONTAINER_SUMMARY_LIST_MAX + 1 }, () => summary().children[0]),
    })).toBe(false)
  })

  test('the package root exports the contract and the lanes', () => {
    expect(root.ContainerSummarySchema).toBe(ContainerSummarySchema)
    expect(root.CONTAINER_SUMMARY_VERSION).toBe(1)
    expect(root.workLaneHelper).toBe(workLaneHelper)
    expect(root.VIABLE_WORK_LANE_OF).toBe(VIABLE_WORK_LANE_OF)
    expect(root.ViableWorkLane).toBe(ViableWorkLane)
  })
})
