import { describe, expect, test } from 'bun:test'
import Ajv from 'ajv'
import {
  ATTEMPT_CIRCLES_MAX, ATTEMPT_RESULTS, ATTEMPT_STAGES, ATTEMPT_TEXT_CHARS, ATTEMPT_TRIES_MAX, ATTEMPT_WRITES_MAX, ATTEMPTS_PER_TARGET,
  CARD_ATTEMPTS_VERSION,
} from '../src/attempts/consts.js'
import { attemptsHelper } from '../src/attempts/log.js'
import { CardAttemptsDocumentSchema } from '../src/attempts/schemas.js'
import type { AttemptDraft, AttemptWrite, CardAttemptsDocument } from '../src/attempts/types.js'
import * as barrel from '../src/index.js'

const AT = '2026-12-01T10:00:00.000Z'
const LATER = '2026-12-02T10:00:00.000Z'
const C1 = attemptsHelper.targetOf.criterion('C1')
const C2 = attemptsHelper.targetOf.criterion('C2')
const LIST = 'sources/web/src/list.tsx'
const API = 'sources/api/src/list.ts'

const write = (path: string, before: string | null, after: string | null): AttemptWrite => ({ path, before, after })

const draft = (patch: Partial<AttemptDraft> = {}): AttemptDraft => ({
  target: C1, stage: 'development', runId: 'run-1', at: AT, failed: { summary: 'The list is empty.' }, proposed: 'Read the records first.',
  wrote: [write(LIST, 'a', 'b')], result: 'still-failing', ...patch,
})

const logOf = (...drafts: AttemptDraft[]): CardAttemptsDocument => drafts.reduce(attemptsHelper.append, attemptsHelper.empty())

const times = (count: number, patch: Partial<AttemptDraft> = {}): AttemptDraft[] => Array.from({ length: count }, () => draft(patch))

describe('viable-common - the retry log', () => {
  test('the five targets', () => {
    const { criterion, gap, finding, test: testOf, build } = attemptsHelper.targetOf
    expect([criterion('F2.C1'), gap('G3'), finding('unserved:orders'), testOf('tests/unit/a.test.ts', 'lists > sorts'), build()])
      .toEqual(['criterion:F2.C1', 'gap:G3', 'finding:unserved:orders', 'test:tests/unit/a.test.ts#lists > sorts', 'build'])
  })

  test('a try takes the next id, counts, and stands last; the log it was added to is left as it was', () => {
    const empty = attemptsHelper.empty()
    expect(empty).toEqual({ version: CARD_ATTEMPTS_VERSION, entries: [] })
    const one = attemptsHelper.append(null, draft())
    const two = attemptsHelper.append(one, draft({ target: C2 }))
    expect(two.entries.map(entry => [entry.id, entry.target])).toEqual([['A1', C1], ['A2', C2]])
    expect(one.entries).toHaveLength(1)
    expect(two.counts).toEqual({ [C1]: { tries: 1, circles: 0 }, [C2]: { tries: 1, circles: 0 } })
    expect(attemptsHelper.of(two, C2).map(entry => entry.id)).toEqual(['A2'])
    expect(attemptsHelper.of(undefined, C1)).toEqual([])
    expect(attemptsHelper.countOf(null, C1)).toEqual({ tries: 0, circles: 0 })
  })

  test('the texts and the writes of a try are cut to their bounds', () => {
    const long = 'x'.repeat(ATTEMPT_TEXT_CHARS + 50)
    const [entry] = logOf(draft({
      failed: { summary: long, ref: 'tests/unit/a.test.ts > lists' }, proposed: long, observed: long, circle: { of: 'A9', why: long },
      wrote: Array.from({ length: ATTEMPT_WRITES_MAX + 5 }, (_, at) => write(`file-${at}`, null, 'h')),
    })).entries
    for (const text of [entry!.failed.summary, entry!.proposed, entry!.observed!, entry!.circle!.why]) {
      expect(text).toHaveLength(ATTEMPT_TEXT_CHARS)
      expect(text.endsWith('…')).toBe(true)
    }
    expect(entry!.failed.ref).toBe('tests/unit/a.test.ts > lists')
    expect(entry!.wrote).toHaveLength(ATTEMPT_WRITES_MAX)
    // A text of the exact length is whole.
    expect(logOf(draft({ proposed: 'y'.repeat(ATTEMPT_TEXT_CHARS) })).entries[0]!.proposed.endsWith('y')).toBe(true)
  })

  test('a target keeps its last entries, the other targets all of theirs; the counts keep what was dropped; no id comes back', () => {
    const extra = 3
    const log = logOf(draft({ target: C2 }), ...times(ATTEMPTS_PER_TARGET + extra))
    expect(attemptsHelper.of(log, C1)).toHaveLength(ATTEMPTS_PER_TARGET)
    expect(attemptsHelper.of(log, C1)[0]!.id).toBe(`A${2 + extra}`)
    expect(attemptsHelper.of(log, C2).map(entry => entry.id)).toEqual(['A1'])
    expect(attemptsHelper.countOf(log, C1).tries).toBe(ATTEMPTS_PER_TARGET + extra)
    expect(attemptsHelper.append(log, draft({ target: C2 })).entries.at(-1)!.id).toBe(`A${ATTEMPTS_PER_TARGET + extra + 2}`)
  })

  test('a circle: the tree is back where it stood before or after an earlier try', () => {
    const log = logOf(draft({ wrote: [write(LIST, 'a', 'b')] }), draft({ wrote: [write(LIST, 'b', 'c'), write(API, null, 'x')] }))
    // Undone: what the second try found.
    expect(attemptsHelper.stateCircleOf(log, C1, [write(LIST, 'c', 'b'), write(API, 'x', null)])?.id).toBe('A2')
    // Both undone at once: what the first try found.
    expect(attemptsHelper.stateCircleOf(log, C1, [write(LIST, 'c', 'a'), write(API, 'x', null)])?.id).toBe('A1')
    // Repeated, though another run changed the files in between.
    expect(attemptsHelper.stateCircleOf(log, C1, [write(LIST, 'd', 'c')])?.id).toBe('A2')
    expect(attemptsHelper.stateCircleOf(log, C1, [write(LIST, 'c', 'a')])?.id).toBe('A1')
  })

  test('a new state is no circle: new content, a file no try wrote, or two old halves that never stood together', () => {
    const log = logOf(draft({ wrote: [write(LIST, 'a', 'b')] }), draft({ wrote: [write(LIST, 'b', 'c'), write(API, null, 'x')] }))
    expect(attemptsHelper.stateCircleOf(log, C1, [write(LIST, 'c', 'd')])).toBeNull()
    expect(attemptsHelper.stateCircleOf(log, C1, [write(LIST, 'c', 'b'), write('sources/web/src/new.tsx', null, 'n')])).toBeNull()
    expect(attemptsHelper.stateCircleOf(log, C1, [write(LIST, 'c', 'a'), write(API, 'y', 'x')])).toBeNull()
    // The tries of another target say nothing about this one.
    expect(attemptsHelper.stateCircleOf(log, C2, [write(LIST, 'c', 'b')])).toBeNull()
  })

  test('nothing written repeats the latest try; the first try of a target repeats none', () => {
    const log = logOf(draft(), draft({ wrote: [write(LIST, 'b', 'c')] }))
    expect(attemptsHelper.stateCircleOf(log, C1, [])?.id).toBe('A2')
    // The same content written again changed nothing.
    expect(attemptsHelper.stateCircleOf(log, C1, [write(API, 'x', 'x')])?.id).toBe('A2')
    // A file left as it was says nothing beside one that changed.
    expect(attemptsHelper.stateCircleOf(log, C1, [write(LIST, 'c', 'd'), write(API, 'x', 'x')])).toBeNull()
    expect(attemptsHelper.stateCircleOf(null, C1, [])).toBeNull()
  })

  test('a target closes on one circle more than allowed, or on the last try allowed', () => {
    const circling = (count: number): CardAttemptsDocument => logOf(...times(count, { circle: { of: 'A1', why: 'The same change.' } }))
    expect(attemptsHelper.closed(circling(ATTEMPT_CIRCLES_MAX), C1)).toBe(false)
    expect(attemptsHelper.closed(circling(ATTEMPT_CIRCLES_MAX + 1), C1)).toBe(true)
    expect(attemptsHelper.closed(circling(ATTEMPT_CIRCLES_MAX + 1), C2)).toBe(false)
    expect(attemptsHelper.closed(logOf(...times(ATTEMPT_TRIES_MAX - 1)), C1)).toBe(false)
    expect(attemptsHelper.closed(logOf(...times(ATTEMPT_TRIES_MAX)), C1)).toBe(true)
    expect(attemptsHelper.closed(null, C1)).toBe(false)
  })

  test('a reset starts the counting again and keeps the entries, which still show a circle', () => {
    const tired = logOf(...times(ATTEMPT_TRIES_MAX))
    const fresh = attemptsHelper.reset(tired, C1, LATER)
    expect(attemptsHelper.closed(fresh, C1)).toBe(false)
    expect(attemptsHelper.countOf(fresh, C1)).toEqual({ tries: 0, circles: 0 })
    expect(fresh.entries).toEqual(tired.entries)
    expect(fresh.resets).toEqual({ [C1]: LATER })
    expect(attemptsHelper.countOf(tired, C1).tries).toBe(ATTEMPT_TRIES_MAX)
    expect(attemptsHelper.countOf(attemptsHelper.append(fresh, draft({ at: LATER })), C1)).toEqual({ tries: 1, circles: 0 })
    expect(attemptsHelper.stateCircleOf(fresh, C1, [write(LIST, 'b', 'a')])).not.toBeNull()
  })

  test('a log without counters is counted from its entries, past the target\'s reset', () => {
    const { counts: _, ...bare } = logOf(draft(), draft({ at: LATER, circle: { of: 'A1', why: 'The same change.' } }))
    expect(attemptsHelper.countOf(bare, C1)).toEqual({ tries: 2, circles: 1 })
    expect(attemptsHelper.countOf({ ...bare, resets: { [C1]: AT } }, C1)).toEqual({ tries: 1, circles: 1 })
    expect(attemptsHelper.append(bare, draft()).counts).toEqual({ [C1]: { tries: 3, circles: 1 } })
  })

  test('the stored shape', () => {
    const valid = new Ajv({ allErrors: true }).compile(CardAttemptsDocumentSchema)
    const full = attemptsHelper.reset(logOf(
      draft({
        criteria: ['C1'], gap: 'G1', item: 'story:orders', observed: 'Still empty.', circle: { of: 'A1', why: 'The same change.' },
        failed: { summary: 'The list is empty.', ref: '/orders' },
      }),
      ...[C2, attemptsHelper.targetOf.gap('G1'), attemptsHelper.targetOf.finding('k'), attemptsHelper.targetOf.test('a', 'b'), attemptsHelper.targetOf.build()]
        .map(target => draft({ target })),
    ), C1, LATER)
    expect(valid(full)).toBe(true)
    expect(valid(attemptsHelper.empty())).toBe(true)
    const [entry] = full.entries
    expect(valid({ ...full, counts: null, resets: null, entries: [{ ...entry, criteria: null, gap: null, item: null, observed: null, circle: null }] })).toBe(true)
    for (const bad of [
      { ...entry, id: 'G1' }, { ...entry, target: 'C1' }, { ...entry, target: 'builds' }, { ...entry, stage: 'design' }, { ...entry, result: 'ok' },
      { ...entry, extra: 1 }, { ...entry, wrote: [{ path: 'a', before: null }] }, { ...entry, failed: { summary: 'x', at: AT } },
    ]) expect(valid({ ...full, entries: [bad] })).toBe(false)
    expect(valid({ ...full, extra: true })).toBe(false)
    expect(valid({ ...full, counts: { [C1]: { tries: 1 } } })).toBe(false)
    expect([...ATTEMPT_STAGES]).toEqual(['development', 'tests', 'fix-gaps'])
    expect([...ATTEMPT_RESULTS]).toEqual(['fixed', 'still-failing', 'new-failure', 'reverted', 'nothing-written', 'check-corrected'])
  })

  test('the bounds and the version, exported through the barrel', () => {
    expect([CARD_ATTEMPTS_VERSION, ATTEMPTS_PER_TARGET, ATTEMPT_TEXT_CHARS, ATTEMPT_WRITES_MAX, ATTEMPT_CIRCLES_MAX, ATTEMPT_TRIES_MAX])
      .toEqual([1, 12, 600, 40, 2, 10])
    expect(barrel.attemptsHelper).toBe(attemptsHelper)
    expect(barrel.CardAttemptsDocumentSchema).toBe(CardAttemptsDocumentSchema)
  })
})
