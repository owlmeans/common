import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import { CARD_GAPS_VERSION } from '../src/gaps/consts.js'
import { gapInductionHelper } from '../src/gaps/induction.js'
import { gapQuestionHelper } from '../src/gaps/questions.js'
import { CardGapsDocumentSchema } from '../src/gaps/schemas.js'
import type { AcceptanceCriterion, AcceptanceDocument } from '../src/acceptance/types.js'
import type { CardGapsDocument, Gap, GapAnswer, GapInduction, GapProposal } from '../src/gaps/types.js'
import * as barrel from '../src/index.js'

const AT = '2026-12-19T10:00:00.000Z'

const gap = (id: string, proposal?: Partial<GapProposal>, over: Partial<Gap> = {}): Gap => ({
  id, status: 'open', kind: 'conflict', evidence: [], ...over,
  ...(proposal != null ? { proposal: { id: `P1.${id}`, kind: 'reenter', change: 'c', reason: 'r', ...proposal } } : {}),
})

const asked = (id: string, proposal: Partial<GapProposal> = {}, answer?: GapAnswer): Gap => gap(id, {
  kind: 'amend-criteria', ...proposal,
  question: {
    id: `q:${id}`, text: 'Change it?', askedAt: AT,
    options: [{ value: 'accept', label: 'Change' }, { value: 'keep', label: 'Leave' }],
    ...(answer != null ? { answer, answeredAt: AT } : {}),
  },
})

const documentOf = (...gaps: Gap[]): CardGapsDocument => ({ version: CARD_GAPS_VERSION, gaps })
const ids = (gaps: Gap[]): string[] => gaps.map(one => one.id)

describe('viable-common - gapQuestionHelper', () => {
  test('a criterion only added to a slice holds back no other fix of it (live: a count bug waited for "add a criterion?")', () => {
    const doc = documentOf(
      asked('G2', { slice: 'story:US-1', adds: true }),
      gap('G4', { slice: 'story:US-1' }),
      // A reword of the slice, or the added criterion's own fix, still waits.
      asked('G5', { slice: 'story:US-2', criterion: 'C4' }), gap('G6', { slice: 'story:US-2' }),
      asked('G7', { slice: 'story:US-3', adds: true, criterion: 'C9' }), gap('G8', { slice: 'story:US-3', criterion: 'C9' }),
    )
    expect(ids(gapQuestionHelper.due(doc))).toEqual(['G4'])
    expect(ids(gapQuestionHelper.open(doc))).toEqual(['G2', 'G5', 'G7'])
  })

  test('a fix that needs no answer is due while questions about other parts wait', () => {
    const held = documentOf(asked('G1', { slice: 'flow:F1' }), gap('G2', { slice: 'flow:F2' }), gap('G3'))
    expect(ids(gapQuestionHelper.open(held))).toEqual(['G1'])
    // G3 was never reviewed: nothing is proposed for it.
    expect(ids(gapQuestionHelper.due(held))).toEqual(['G2'])
    expect(gapQuestionHelper.due(null)).toEqual([])
  })

  test('a decided gap is due unless an open question shapes it; the answer that settles the question frees it', () => {
    const held = documentOf(
      asked('G1', { slice: 'flow:F1' }, 'accept'),
      // A fix that needs no answer goes beside the questions.
      gap('G2', { slice: 'flow:F1' }),
      // An open question of its slice, criterion or requirement is answered first.
      asked('G3', { slice: 'flow:F2' }, 'accept'),
      asked('G4', { slice: 'flow:F2', criterion: 'F9.C1', requirement: 'R7' }),
      asked('G5', { slice: 'flow:F3', criterion: 'F9.C1' }, 'accept'),
      asked('G6', { slice: 'flow:F4', requirement: 'R7' }, 'accept'),
      gap('G7'),
      gap('G8', { slice: 'flow:F2' }),
    )
    expect(ids(gapQuestionHelper.due(held))).toEqual(['G1', 'G2'])
    const settled = gapQuestionHelper.answer(held, [{ question: 'q:G4', answer: 'keep' }], { at: AT }).document
    expect(ids(gapQuestionHelper.due(settled))).toEqual(['G1', 'G2', 'G3', 'G5', 'G6', 'G8'])
  })

  test('a fix an open question shapes still waits for its answer', () => {
    const held = documentOf(
      asked('G1', { slice: 'flow:F1', criterion: 'F1.C2' }), gap('G2', { slice: 'flow:F1' }), gap('G3', { slice: 'flow:F5', criterion: 'F1.C2' }),
      asked('G4', { kind: 'amend-requirements', requirement: 'R2' }), gap('G5', { requirement: 'R2' }),
    )
    expect(gapQuestionHelper.due(held)).toEqual([])
    const accepted = gapQuestionHelper.answer(held, [{ question: 'q:G1', answer: 'accept' }], { at: AT }).document
    expect(ids(gapQuestionHelper.due(accepted))).toEqual(['G1', 'G2', 'G3'])
  })

  test('an answered gap waits while its own slice still asks', () => {
    const held = documentOf(asked('G1', { slice: 'flow:F1' }, 'accept'), asked('G2', { slice: 'flow:F1' }))
    expect(gapQuestionHelper.due(held)).toEqual([])
  })

  test('an open waiver question holds back nothing, and a waiver waits for nothing', () => {
    const open = documentOf(asked('G1', { slice: 'flow:F1' }, 'accept'), asked('G2', { slice: 'flow:F1', kind: 'waive' }), gap('G3', { slice: 'flow:F1' }))
    expect(ids(gapQuestionHelper.due(open))).toEqual(['G1', 'G3'])
    const waived = documentOf(asked('G1', { slice: 'flow:F1' }), asked('G2', { slice: 'flow:F1', kind: 'waive' }, 'waive'))
    expect(ids(gapQuestionHelper.due(waived))).toEqual(['G2'])
  })

  test('a gap left for later gives no work, and frees the fixes its question shaped', () => {
    const one = documentOf(asked('G1', {}, 'keep'), asked('G2'), gap('G3', { slice: 'flow:F2' }))
    expect(ids(gapQuestionHelper.due(one))).toEqual(['G3'])
    const shaped = documentOf(asked('G1', { slice: 'flow:F1' }), gap('G2', { slice: 'flow:F1' }))
    expect(gapQuestionHelper.due(shaped)).toEqual([])
    const kept = gapQuestionHelper.answer(shaped, [{ question: 'q:G1', answer: 'keep' }], { at: AT }).document
    expect(ids(gapQuestionHelper.due(kept))).toEqual(['G2'])
    expect(gapQuestionHelper.due(documentOf(asked('G1', {}, 'keep')))).toEqual([])
  })

  test('a scope takes its own gaps, and still heeds the questions outside it', () => {
    const held = documentOf(gap('G1', { slice: 'flow:F1' }), gap('G2', { slice: 'flow:F2' }), asked('G3', { slice: 'flow:F2' }))
    expect(ids(gapQuestionHelper.due(held, ['G1', 'G2']))).toEqual(['G1'])
    // A question inside the scope holds back only what it shapes.
    expect(ids(gapQuestionHelper.due(held, ['G1', 'G3']))).toEqual(['G1'])
  })

  test('answers land on their questions; an unknown, unoffered or settled one is refused', () => {
    const held = documentOf(asked('G1'), asked('G2', {}, 'accept'), gap('G3', {}, { status: 'fixed' }), asked('G4', {}, 'keep'))
    const given = gapQuestionHelper.answer(held, [
      { question: 'q:G1', answer: 'accept' }, { question: 'q:G2', answer: 'keep' }, { question: 'q:G9', answer: 'keep' },
      // A gap left for later gave no run any work: its answer still changes.
      { question: 'q:G4', answer: 'accept' },
    ], { at: AT, settled: true })
    expect(given.answered).toEqual(['G1', 'G4'])
    expect(given.refused).toEqual(['q:G2', 'q:G9'])
    expect(given.document.gaps[0]!.proposal!.question).toMatchObject({ answer: 'accept', answeredAt: AT })
    expect(gapQuestionHelper.answer(held, [{ question: 'q:G2', answer: 'keep' }], { at: AT }).answered).toEqual(['G2'])
    expect(gapQuestionHelper.answer(held, [{ question: 'q:G1', answer: 'waive' }], { at: AT })).toMatchObject({ answered: [], refused: ['q:G1'] })
    expect(held.gaps[0]!.proposal!.question).not.toHaveProperty('answer')
  })

  test('a question names its card, and every asking of a proposal is a question of its own', () => {
    const first = gapQuestionHelper.idOf('card1', 'P1.G2', AT)
    expect(first.startsWith(`${gapQuestionHelper.idOf('card1', 'P1.G2')}:`)).toBe(true)
    expect(gapQuestionHelper.idOf('card1', 'P1.G2', '2026-12-19T10:00:00.001Z')).not.toBe(first)
    expect(gapQuestionHelper.cardOf(first)).toBe('card1')
    expect(gapQuestionHelper.cardOf('task:card1:secret:KEY')).toBeNull()
    expect(gapQuestionHelper.cardOf('restore:card1')).toBeNull()
  })

  test('a person edits the document without its proposals and inductions, and they come back as stored', () => {
    const induction: GapInduction = { of: 'abcd0123', hint: 'outcome', at: AT }
    const stored = documentOf(asked('G1', {}, 'accept'), gap('G2', undefined, { by: 'person', induction }))
    const edited = gapQuestionHelper.withoutProposals(stored)
    expect(edited.gaps[0]).not.toHaveProperty('proposal')
    expect(edited.gaps[1]).not.toHaveProperty('induction')
    edited.gaps[1] = { ...edited.gaps[1]!, note: 'mine' }
    expect(gapQuestionHelper.withProposalsOf(edited, stored)).toEqual(documentOf(stored.gaps[0]!, { ...stored.gaps[1]!, note: 'mine' }))
    // What a person's draft carries of them never lands: the stored ones do.
    const forged = documentOf({ ...stored.gaps[1]!, induction: { of: 'x', criterion: 'G2', at: AT } })
    expect(gapQuestionHelper.withProposalsOf(forged, stored).gaps[0]!.induction).toEqual(induction)
  })

  test('an induced criterion\'s fix asks nobody: due at once, shaping nothing, held only by a reword question on its slice', () => {
    const induced = (id: string, slice: string): Gap =>
      gap(id, { kind: 'amend-criteria', adds: true, induced: true, criterion: id, slice }, { by: 'person' })
    // Due beside an open waiver question, and it holds back no fix of its slice.
    const free = documentOf(induced('G1', 'story:US-1'), gap('G2', { slice: 'story:US-1' }), asked('G3', { kind: 'waive', slice: 'story:US-1' }))
    expect(ids(gapQuestionHelper.due(free))).toEqual(['G1', 'G2'])
    expect(ids(gapQuestionHelper.open(free))).toEqual(['G3'])
    // A reword asked on its slice holds it back; a criterion only added there does not.
    expect(ids(gapQuestionHelper.due(documentOf(induced('G1', 'story:US-1'), asked('G2', { slice: 'story:US-1', criterion: 'C2' }))))).toEqual([])
    expect(ids(gapQuestionHelper.due(documentOf(induced('G1', 'story:US-1'), asked('G2', { slice: 'story:US-1', adds: true }))))).toEqual(['G1'])
  })

  test('the stored shape takes a proposal, its question and its design patches', () => {
    const valid = new Ajv().compile(CardGapsDocumentSchema)
    expect(valid(documentOf(gap('G1', { kind: 'amend-criteria', adds: true, induced: true }, {
      by: 'person', induction: { of: 'abcd0123', criterion: 'G1', statement: 'The list shows the date', at: AT },
    })))).toBe(true)
    expect(valid(documentOf(gap('G1', undefined, { induction: { of: 'abcd0123', hint: 'scope', at: AT } })))).toBe(true)
    expect(valid(documentOf(gap('G1', undefined, { induction: { of: 'abcd0123', hint: 'guess' as never, at: AT } })))).toBe(false)
    expect(valid(documentOf(gap('G1', undefined, { induction: { hint: 'empty', at: AT } as never })))).toBe(false)
    expect(valid(documentOf(asked('G1', { slice: 'flow:F1', adds: true, verify: ['e2e'], reentry: 'test-wrong' }, 'accept')))).toBe(true)
    expect(valid(documentOf(gap('G1', { kind: 'amend-design', patches: [{ id: 'A1.1', patch: { op: 'put', piece: { specs: { ux: 'x' } } } }] })))).toBe(true)
    expect(valid(documentOf(gap('G1', { kind: 'guess' as never })))).toBe(false)
  })
})

const criterionOf = (id: string, gapId?: string): AcceptanceCriterion => ({
  id, statement: `${id} holds`, kind: 'ui', requirements: [], verify: ['e2e'], status: 'unverified', ...(gapId != null ? { gap: gapId, origin: 'restore' } : {}),
})

describe('viable-common - gapInductionHelper', () => {
  test('exported through the barrel', () => {
    expect(barrel.gapInductionHelper).toBe(gapInductionHelper)
    expect(barrel.GAP_HINTS).toEqual(['empty', 'outcome', 'place', 'actor', 'example', 'scope'])
    expect(barrel.ACCEPTANCE_INDUCED_PREFIX).toBe('G')
  })

  test('digestOf reads the note and the proposed fix, blind to case and spacing, and tells them apart', () => {
    const one = gapInductionHelper.digestOf({ note: 'The list  shows the DATE', proposedFix: 'add it' })
    expect(one).toMatch(/^[0-9a-f]{8}$/)
    expect(gapInductionHelper.digestOf({ note: ' the list shows the date ', proposedFix: 'Add  it' })).toBe(one)
    expect(gapInductionHelper.digestOf({ note: 'The list shows the date' })).not.toBe(one)
    expect(gapInductionHelper.digestOf({ note: 'add it', proposedFix: 'The list shows the date' })).not.toBe(one)
    expect(gapInductionHelper.digestOf({})).toBe(gapInductionHelper.digestOf({ note: '  ', proposedFix: '' }))
  })

  test('blank: fewer letters than a meaning needs, in any script', () => {
    for (const empty of [{}, { note: '' }, { note: '  ?? 12 !!' }, { note: 'ok' }, { note: 'x', proposedFix: '1' }]) {
      expect(gapInductionHelper.blank(empty)).toBe(true)
    }
    for (const said of [{ note: 'bad' }, { note: 'нет даты' }, { note: '日付がない' }, { note: 'x', proposedFix: 'add it' }]) {
      expect(gapInductionHelper.blank(said)).toBe(false)
    }
  })

  test('ids, own gaps and a standing hint', () => {
    expect(gapInductionHelper.idOf('G3')).toBe('G3')
    expect(gapInductionHelper.idOf('G3', 'F2')).toBe('F2.G3')
    expect(gapInductionHelper.isOwnId('G3', 'F2.G3')).toBe(true)
    expect(gapInductionHelper.isOwnId('G3', 'G31')).toBe(false)
    const mine = gap('G3', undefined, { by: 'person', note: 'the list should show the date' })
    expect(gapInductionHelper.own(mine)).toBe(true)
    expect(gapInductionHelper.own({ ...mine, criterion: 'F2.G3' })).toBe(true)
    expect(gapInductionHelper.own({ ...mine, criterion: 'C2' })).toBe(false)
    expect(gapInductionHelper.own({ ...mine, by: 'engine' })).toBe(false)
    expect(gapInductionHelper.own({ ...mine, by: undefined })).toBe(false)
    const hint: GapInduction = { of: gapInductionHelper.digestOf(mine), hint: 'outcome', at: AT }
    expect(gapInductionHelper.hinted({ ...mine, induction: hint })).toBe(true)
    // Edited since, it is read again.
    expect(gapInductionHelper.hinted({ ...mine, note: 'the list should show the date it was added', induction: hint })).toBe(false)
    expect(gapInductionHelper.hinted({ ...mine, induction: { of: hint.of, criterion: 'G3', at: AT } })).toBe(false)
    expect(gapInductionHelper.hinted(mine)).toBe(false)
  })

  test('retired drops an induced criterion no gap needs: removed, waived, or no longer named by its induction', () => {
    const acceptance: AcceptanceDocument = {
      version: 1,
      flows: [{ id: 'F1', title: 'T', narrative: 'N', requirements: [], criteria: [
        criterionOf('C1'), criterionOf('G1', 'G1'), criterionOf('G2', 'G2'), criterionOf('G3', 'G3'), criterionOf('G4', 'G4'),
        criterionOf('G5', 'G5'), criterionOf('G6', 'G6'),
      ] }],
    }
    const induced = (id: string, status: Gap['status'], criterion = id): Gap =>
      gap(id, undefined, { by: 'person', status, criterion: id, induction: { of: 'abcd0123', criterion, statement: 's', at: AT } })
    const gaps = documentOf(
      // Open and fixed keep theirs; waived, removed (G4) or re-induced elsewhere (G5) drop theirs.
      induced('G1', 'open'), induced('G2', 'fixed'), induced('G3', 'waived'), induced('G5', 'open', 'F2.G5'),
      // Another open gap naming it keeps it.
      gap('G7', undefined, { kind: 'failing-test', criterion: 'G6' }),
    )
    const { document, dropped } = gapInductionHelper.retired(acceptance, gaps)
    expect(dropped).toEqual(['G3', 'G4', 'G5'])
    expect(document.flows[0]!.criteria.map(each => each.id)).toEqual(['C1', 'G1', 'G2', 'G6'])
    // Nothing to drop: the same document.
    expect(gapInductionHelper.retired(document, gaps).document).toBe(document)
    expect(gapInductionHelper.retired(acceptance, null).dropped).toEqual(['G1', 'G2', 'G3', 'G4', 'G5', 'G6'])
  })
})
