import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import type { EvidenceRef } from '../src/acceptance/types.js'
import { GAP_KINDS, GAP_STATUSES } from '../src/gaps/consts.js'
import { gapInductionHelper } from '../src/gaps/induction.js'
import { GapSchema } from '../src/gaps/schemas.js'
import { gapTextHelper } from '../src/gaps/text.js'
import { GAP_CAUSE_OF_KIND, GAP_NOTE_CHARS, GAP_TITLE_CHARS } from '../src/gaps/text/consts.js'
import type { Gap } from '../src/gaps/types.js'
import * as barrel from '../src/index.js'

const gap = (patch: Partial<Gap> = {}): Gap => ({ id: 'G1', kind: 'stall', evidence: [], status: 'open', by: 'engine', ...patch })

const FAILED_TEST: EvidenceRef = { kind: 'test', ref: 'tests/unit/orders.test.ts > lists > newest first', excerpt: 'Expected: 2\n  Received: 1' }
const FAILED_CHECK: EvidenceRef = { kind: 'exploration', ref: '/orders#user', excerpt: 'The list stays empty after an order is placed. It never loads.' }
const RECORDED: EvidenceRef = {
  kind: 'exploration', ref: '.viable/explore/spec-1-build/story-US-1.user.c1d9.7afa/F1.C4@user', excerpt: 'As user: The row stays after it is deleted. The list never shows it is empty.',
}
const FINDING: EvidenceRef = { kind: 'finding', ref: 'unserved:orders', excerpt: 'nothing answers the call that cancels an order. Bind it.' }

/** The gap `root` caused. */
const childOf = (id: string, root: string): Gap => gap({ id, cause: { kind: 'finding', text: `${id} follows from ${root}.`, root } })

const shown = (gaps: Gap[]): Array<[string, string[]]> =>
  gapTextHelper.groups(gaps).map(group => [group.root.id, group.children.map(child => child.id)])

describe('viable-common - gapTextHelper', () => {
  test('a gap of any kind with no text gets all four, with evidence and without', () => {
    const valid = new Ajv().compile(GapSchema)
    for (const kind of GAP_KINDS) {
      for (const evidence of [[], [FAILED_TEST], [FAILED_CHECK], [FINDING], [{ kind: 'diagnostic', ref: 'build:api' }] as EvidenceRef[]]) {
        for (const target of [{}, { criterion: 'C3' }, { requirement: 'R2' }]) {
          const bare = gap({ kind, evidence, ...target })
          const full = gapTextHelper.complete(bare)
          for (const text of [full.title, full.cause?.text, full.proposedFix, full.note]) expect((text ?? '').length).toBeGreaterThan(10)
          expect(full.title!.length).toBeLessThanOrEqual(GAP_TITLE_CHARS)
          expect(full.note!.length).toBeLessThanOrEqual(GAP_NOTE_CHARS)
          expect(full.cause!.text.startsWith(full.title!.replace(/…$/, ''))).toBe(true)
          expect(full.cause!.ref).toBe(evidence[0]?.ref)
          expect(valid(full)).toBe(true)
          expect(bare).toEqual(gap({ kind, evidence, ...target }))
          expect(gapTextHelper.titleOf(bare)).toBe(full.title!)
        }
      }
    }
  })

  test('the cause kind follows the gap\'s kind; a failing test is read off its evidence', () => {
    const causeOf = (patch: Partial<Gap>) => gapTextHelper.complete(gap(patch)).cause!.kind
    expect(GAP_KINDS.map(kind => causeOf({ kind }))).toEqual(['design', 'capability', 'unbuilt', 'finding', 'decision', 'circle'])
    expect(GAP_KINDS.map(kind => GAP_CAUSE_OF_KIND[kind])).toEqual(['design', 'capability', 'unbuilt', 'finding', 'decision', 'circle'])
    expect(causeOf({ kind: 'failing-test', evidence: [FAILED_TEST] })).toBe('test')
    expect(causeOf({ kind: 'failing-test', evidence: [FAILED_CHECK] })).toBe('check')
    expect(causeOf({ kind: 'failing-test', evidence: [FINDING, FAILED_CHECK, FAILED_TEST] })).toBe('test')
    expect(causeOf({ kind: 'failing-test', evidence: [FINDING] })).toBe('finding')
    expect(causeOf({ kind: 'conflict', evidence: [FAILED_TEST] })).toBe('design')
  })

  test('the texts say what the gap records: the test by its name, the finding in its own words, the file to change', () => {
    expect(gapTextHelper.complete(gap({ kind: 'failing-test', criterion: 'C3', evidence: [FINDING, FAILED_TEST] }))).toMatchObject({
      title: 'The test "lists > newest first" fails for criterion C3',
      cause: { kind: 'test', text: 'The test "lists > newest first" fails for criterion C3. It reports: Expected: 2 Received: 1.', ref: FAILED_TEST.ref },
      proposedFix: 'Correct the application until the test "lists > newest first" passes, or correct the test if it asks for something criterion C3 does not.',
      note: 'Still open after the last check.',
    })
    expect(gapTextHelper.complete(gap({
      kind: 'missing-artifact', requirement: 'R2', evidence: [FINDING], owner: { files: ['sources/api/src/orders.ts'], symbols: [] },
    }))).toMatchObject({
      title: 'Nothing answers the call that cancels an order',
      cause: { kind: 'unbuilt', text: 'Nothing answers the call that cancels an order. A part requirement R2 needs was not built.', ref: FINDING.ref },
      proposedFix: 'Build the missing part requirement R2 needs in sources/api/src/orders.ts.',
      note: 'Still open after the last check.',
    })
  })

  test('a note nobody wrote says the state of the gap — never its evidence again, never an address', () => {
    const noteOf = (patch: Partial<Gap>) => gapTextHelper.complete(gap(patch)).note
    expect(noteOf({})).toBe('No evidence was recorded for this gap.')
    expect(noteOf({ evidence: [{ kind: 'probe', ref: 'boot:api' }] })).toBe('Still open after the last check.')
    for (const evidence of [FAILED_TEST, FAILED_CHECK, FINDING, RECORDED]) {
      for (const status of GAP_STATUSES) {
        const note = noteOf({ status, evidence: [evidence] })!
        expect(note).not.toContain(evidence.ref)
        expect(note).not.toContain(evidence.excerpt!.slice(0, 12))
      }
    }
    // Stored while the gap was open, it is not told as open once the gap is settled, nor as unshown once something shows it.
    const stored = gapTextHelper.complete(gap({ evidence: [RECORDED] }))
    expect(gapTextHelper.complete({ ...stored, status: 'fixed' }).note).toBe('Fixed: nothing is left to do about it.')
    expect(gapTextHelper.complete({ ...stored, status: 'waived' }).note).toBe('Waived: nothing is done about it.')
    expect(gapTextHelper.complete({ ...gapTextHelper.complete(gap()), evidence: [RECORDED] }).note).toBe('Still open after the last check.')
    expect(gapTextHelper.complete(stored)).toEqual(stored)
  })

  test('a note stored with the file of a check\'s record is read without it, and stays stored as it is', () => {
    const noteOf = (note: string, patch: Partial<Gap> = {}) => gapTextHelper.complete(gap({ evidence: [RECORDED], note, ...patch })).note
    const stored = gap({ evidence: [RECORDED], note: `Seen in ${RECORDED.ref}: ${RECORDED.excerpt}` })
    const before = structuredClone(stored)
    expect(gapTextHelper.complete(stored).note).toBe(RECORDED.excerpt!)
    expect(stored).toEqual(before)
    // Nothing but the address: nobody said anything.
    expect(noteOf(`Seen in ${RECORDED.ref}.`)).toBe('Still open after the last check.')
    expect(noteOf(`Seen in ${'.viable/explore/run/'.repeat(20)}…`)).toBe('Still open after the last check.')
    expect(noteOf(`Seen in ${RECORDED.ref}.\nOnly on a phone.`)).toBe('Only on a phone.')
    // Any other note is a note.
    for (const note of ['Seen in the last two runs.', 'Seen in the build of web: no message was reported.', `The record is ${RECORDED.ref}: read it.`]) expect(noteOf(note)).toBe(note)
    // The person's words are theirs, whatever they open with.
    expect(noteOf(stored.note!, { by: 'person' })).toBe(stored.note!)
    expect(noteOf(stored.note!, { editedBy: 'person' })).toBe(stored.note!)
  })

  test('a gap a person reported is told in their own words', () => {
    const note = 'The total is wrong when I add two items. I expect 20.'
    const full = gapTextHelper.complete(gap({ by: 'person', note }))
    expect(full.title).toBe('The total is wrong when I add two items')
    expect(full.cause!.text).toBe('The total is wrong when I add two items. A person reported a gap in this card.')
    expect(full.note).toBe(note)
  })

  test('long texts are cut, a decimal or a path does not end a sentence', () => {
    const long = gapTextHelper.complete(gap({ evidence: [{ kind: 'finding', ref: 'f', excerpt: `${'word '.repeat(200)}` }] }))
    expect(long.title!.length).toBeLessThanOrEqual(GAP_TITLE_CHARS)
    expect(long.title!.endsWith('…')).toBe(true)
    expect(long.note!.length).toBeLessThanOrEqual(GAP_NOTE_CHARS)
    expect(gapTextHelper.titleOf(gap({ evidence: [{ kind: 'finding', ref: 'f', excerpt: 'sources/api/src/a.ts returns 1.5 items, e.g. half a row. Round it.' }] })))
      .toBe('Sources/api/src/a.ts returns 1.5 items, e.g. half a row')
  })

  test('what the gap already says is never changed; a blank text is none', () => {
    const own: Partial<Gap> = {
      title: 'Own title', cause: { kind: 'outage', text: 'The mail service did not answer.' }, proposedFix: 'Own fix', note: 'Own note',
    }
    expect(gapTextHelper.complete(gap(own))).toEqual(gap(own))
    // Each part on its own.
    for (const key of ['title', 'cause', 'proposedFix', 'note'] as const) {
      const full = gapTextHelper.complete(gap({ [key]: own[key] }))
      expect(full[key]).toEqual(own[key] as never)
    }
    expect(gapTextHelper.complete(gap({ cause: own.cause })).title).toBe('The mail service did not answer')
    expect(gapTextHelper.complete(gap({ note: '  ', proposedFix: '' }))).toMatchObject(
      { note: 'No evidence was recorded for this gap.', proposedFix: gapTextHelper.complete(gap()).proposedFix! })
  })

  test('a gap a person edited keeps its fix and note as they left them; the title and the cause are still filled', () => {
    const evidence = [FINDING]
    const told = gapTextHelper.complete(gap({ evidence }))
    for (const words of [{}, { proposedFix: 'Own fix' }, { note: 'Own note' }, { proposedFix: '', note: '' }, { proposedFix: 'Own fix', note: '  ' }] as Array<Partial<Gap>>) {
      const edited = gap({ evidence, editedBy: 'person', ...words })
      expect(gapTextHelper.complete(edited)).toEqual({ ...edited, title: told.title!, cause: told.cause! })
    }
    expect(gapTextHelper.titleOf(gap({ evidence, editedBy: 'person' }))).toBe(told.title!)
    // Who reported it says nothing about its words.
    expect(gapTextHelper.edited(gap({ editedBy: 'person' }))).toBe(true)
    expect(gapTextHelper.edited(gap({ by: 'person', note: 'Mine' }))).toBe(false)
    expect(gapInductionHelper.own(gap({ editedBy: 'person', note: 'Mine' }))).toBe(false)
  })

  test('groups: roots in document order, each with the gaps it caused', () => {
    expect(shown([childOf('G2', 'G3'), gap({ id: 'G1' }), gap({ id: 'G3' }), childOf('G4', 'G3')])).toEqual([['G1', []], ['G3', ['G2', 'G4']]])
    expect(shown([])).toEqual([])
  })

  test('groups: a gap whose root is missing, or is a child itself, stands as a root', () => {
    expect(shown([childOf('G1', 'G9'), gap({ id: 'G2' })])).toEqual([['G1', []], ['G2', []]])
    expect(shown([gap({ id: 'G1' }), childOf('G2', 'G1'), childOf('G3', 'G2'), childOf('G4', 'G3')])).toEqual([['G1', ['G2']], ['G3', ['G4']]])
  })

  test('groups: a circle ends; every gap stands once', () => {
    expect(shown([childOf('G1', 'G1')])).toEqual([['G1', []]])
    expect(shown([childOf('G1', 'G2'), childOf('G2', 'G1')])).toEqual([['G1', []], ['G2', []]])
    expect(shown([childOf('G1', 'G2'), childOf('G2', 'G3'), childOf('G3', 'G1'), childOf('G4', 'G1')]))
      .toEqual([['G1', ['G4']], ['G2', []], ['G3', []]])
  })

  test('exported through the barrel', () => {
    expect(barrel.gapTextHelper).toBe(gapTextHelper)
    expect(barrel.GAP_CAUSE_KINDS).toHaveLength(9)
  })
})
