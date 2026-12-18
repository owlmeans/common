import { describe, expect, test } from 'bun:test'
import {
  REQUESTED_USER_STORY_CAP, REQUIREMENTS_CAP, REQUIREMENTS_CHUNK_CHARS, REQUIREMENTS_REVIEW_THRESHOLD, RequirementKind,
  RequirementPart, RequirementSource, STORY_REQUIREMENTS_SOFT_MAX, USER_STORY_SPLIT_CAP,
} from '../src/ba/consts.js'
import { ledgerHelper } from '../src/ba/ledger.js'
import { requirementsHelper } from '../src/ba/requirements.js'
import { REQUIREMENTS_CARD_EMPHASIS_TAG } from '../src/ba/requirements/consts.js'
import type { StatedRequirement } from '../src/ba/types.js'
import { SubProject } from '../src/slot/consts.js'
import { SPEC_GROUPING_MAX } from '../src/work/consts.js'
import * as barrel from '../src/index.js'

const item = (id: string, quote: string, extra: Partial<StatedRequirement> = {}): StatedRequirement => ({
  id, quote, statement: `statement of ${quote}`, kind: RequirementKind.Rule, parts: {},
  source: id.startsWith('S') ? RequirementSource.UserStory : id.startsWith('M') ? RequirementSource.Material : RequirementSource.Prompt,
  ...extra,
})

describe('viable-common - requirementsHelper.reconcileIds', () => {
  test('a re-run keeps the ids of the asks it finds again and numbers new ones past the highest', () => {
    const previous = [item('R1', 'tasks have a due date'), item('R2', 'managers approve leave'), item('R3', 'export to CSV')]
    // The re-run reads the person's ideas too: a new ask lands between the old ones in text order.
    const incoming = [
      item('R1', 'Tasks have a  DUE date'), item('R2', 'comments on every task'), item('R3', 'managers approve leave'),
      item('R4', 'export to CSV'), item('R5', 'a weekly digest e-mail'),
    ]
    const { items, withdrawn } = requirementsHelper.reconcileIds(previous, incoming)

    expect(items.map(entry => [entry.id, entry.quote])).toEqual([
      ['R1', 'Tasks have a  DUE date'], ['R2', 'managers approve leave'], ['R3', 'export to CSV'],
      ['R4', 'comments on every task'], ['R5', 'a weekly digest e-mail'],
    ])
    expect(withdrawn).toEqual([])
  })

  test('a dropped ask is withdrawn and its id is never handed to a new one', () => {
    const previous = [item('R1', 'tasks have a due date'), item('R2', 'managers approve leave')]
    const first = requirementsHelper.reconcileIds(previous, [item('R1', 'tasks have a due date'), item('R2', 'a dark theme')])

    expect(first.items.map(entry => entry.id)).toEqual(['R1', 'R3'])
    expect(first.withdrawn).toEqual(['R2'])

    // The next run gets the withdrawn id as reserved: it stays out of use even though no previous item carries it.
    const second = requirementsHelper.reconcileIds(first.items, [...first.items, item('R9', 'a print view')], { reserved: first.withdrawn })
    expect(second.items.map(entry => entry.id)).toEqual(['R1', 'R3', 'R4'])
    expect(second.withdrawn).toEqual([])
  })

  test('a quote merged into another item (alsoQuoted) matches on either side', () => {
    const previous = [item('R1', 'tasks have a due date', { alsoQuoted: ['every task carries a deadline'] })]
    const { items } = requirementsHelper.reconcileIds(previous, [item('R1', 'a print view'), item('R2', 'every task carries a deadline')])

    expect(items.map(entry => [entry.id, entry.quote])).toEqual([['R1', 'every task carries a deadline'], ['R2', 'a print view']])

    const reverse = requirementsHelper.reconcileIds(
      [item('R4', 'every task carries a deadline')],
      [item('R1', 'tasks have a due date', { alsoQuoted: ['every task carries a deadline'] })],
    )
    expect(reverse.items.map(entry => entry.id)).toEqual(['R4'])
  })

  test('each previous item is matched once, and prefixes never cross', () => {
    const previous = [item('R1', 'tasks have a due date'), item('M1', 'tasks have a due date')]
    const { items, withdrawn } = requirementsHelper.reconcileIds(previous, [
      item('R1', 'tasks have a due date'), item('R2', 'tasks have a due date'), item('M1', 'tasks have a due date'),
    ])

    expect(items.map(entry => entry.id)).toEqual(['R1', 'R2', 'M1'])
    expect(withdrawn).toEqual([])
  })

  test('an advice round that quotes more of the sentence keeps the id (the earlier quote inside the new one)', () => {
    const previous = [item('R1', 'tasks have a due date'), item('R2', 'Managers approve leave requests.'), item('R3', 'export to CSV')]
    const { items, withdrawn } = requirementsHelper.reconcileIds(previous, [
      item('R1', 'tasks have a due date'),
      item('R2', 'Managers approve leave requests within two days.'),
      item('R3', 'export to CSV'),
    ])

    expect(items.map(entry => [entry.id, entry.quote])).toEqual([
      ['R1', 'tasks have a due date'], ['R2', 'Managers approve leave requests within two days.'], ['R3', 'export to CSV'],
    ])
    expect(withdrawn).toEqual([])
  })

  test('an advice round that quotes less of the sentence keeps the id (the new quote inside the earlier one)', () => {
    const previous = [item('R1', 'Every task carries a due date and a priority set by its owner'), item('R2', 'a dark theme')]
    const { items, withdrawn } = requirementsHelper.reconcileIds(previous, [
      item('R1', 'a dark theme'), item('R2', 'every task carries a due date'),
    ])

    expect(items.map(entry => [entry.id, entry.quote])).toEqual([['R1', 'every task carries a due date'], ['R2', 'a dark theme']])
    expect(withdrawn).toEqual([])
  })

  test('containment is a fallback: exact quotes are matched first, words are never cut, each previous item once', () => {
    const previous = [item('R1', 'members borrow tools'), item('R2', 'members borrow tools for a week'), item('R3', 'export reports')]
    const { items, withdrawn } = requirementsHelper.reconcileIds(previous, [
      // Contains R1's quote, yet R2's is its exact twin: the exact match wins and R1 stays free for its own.
      item('R1', 'members borrow tools for a week'),
      item('R2', 'members borrow tools'),
      // "port report" is no quote inside "export reports": a match ends and starts on a word's edge.
      item('R3', 'port report'),
    ])

    expect(items.map(entry => [entry.id, entry.quote])).toEqual([
      ['R1', 'members borrow tools'], ['R2', 'members borrow tools for a week'], ['R4', 'port report'],
    ])
    expect(withdrawn).toEqual(['R3'])

    // Two shorter quotes of one earlier sentence: the first in text order keeps the id, the second is new.
    const split = requirementsHelper.reconcileIds([item('R1', 'Passwords are at least 12 characters long and expire every 90 days.')], [
      item('R1', 'Passwords are at least 12 characters long'), item('R2', 'expire every 90 days'),
    ])
    expect(split.items.map(entry => [entry.id, entry.quote])).toEqual([
      ['R1', 'Passwords are at least 12 characters long'], ['R2', 'expire every 90 days'],
    ])
    expect(split.withdrawn).toEqual([])
  })

  test('containment is decided over every pair, the largest share first, and a fragment keeps no id', () => {
    // "a priority" comes first in the text, yet the real successor covers far more of R1's quote.
    const previous = [item('R1', 'Every task carries a due date and a priority set by its owner')]
    const { items, withdrawn } = requirementsHelper.reconcileIds(previous, [
      item('R1', 'a priority'), item('R2', 'every task carries a due date'),
    ])
    expect(Object.fromEntries(items.map(entry => [entry.quote, entry.id]))).toEqual({ 'a priority': 'R2', 'every task carries a due date': 'R1' })
    expect(withdrawn).toEqual([])

    // A fragment alone (less than a third of the earlier quote) is a new ask, and the earlier one is withdrawn.
    const fragment = requirementsHelper.reconcileIds(previous, [item('R1', 'a priority')])
    expect(fragment.items.map(entry => entry.id)).toEqual(['R2'])
    expect(fragment.withdrawn).toEqual(['R1'])
  })

  test('containment never crosses prefixes and never takes a reserved id', () => {
    const previous = [item('M1', 'members borrow tools for a week')]
    const { items, withdrawn } = requirementsHelper.reconcileIds(previous, [item('R1', 'members borrow tools'), item('M1', 'borrow tools for a week')], {
      reserved: ['R1'],
    })

    expect(items.map(entry => [entry.id, entry.quote])).toEqual([['R2', 'members borrow tools'], ['M1', 'borrow tools for a week']])
    expect(withdrawn).toEqual([])
  })

  test('without a previous run the items are numbered in input order', () => {
    const { items, withdrawn } = requirementsHelper.reconcileIds([], [item('R7', 'b'), item('R3', 'a')])

    expect(items.map(entry => [entry.id, entry.quote])).toEqual([['R1', 'b'], ['R2', 'a']])
    expect(withdrawn).toEqual([])
  })
})

describe('viable-common - requirementsHelper.card with emphasis', () => {
  const items = (): StatedRequirement[] => [
    item('R2', 'store it with @owlmeans/planning', {
      parts: { tech: 'Keep tasks as @owlmeans/planning cards.', ux: 'Tasks open in a side panel.' },
      packages: [{ name: '@owlmeans/planning', side: SubProject.Backend }],
    }),
    item('R1', 'users log in with Google', { kind: RequirementKind.Platform, note: 'The platform signs people in.' }),
    item('S1', 'a green approve button', { kind: RequirementKind.UserStory, parts: { ui: 'A green approve button.' } }),
  ]

  test('lists every requirement and every part, tagging the emphasised ones', () => {
    const card = requirementsHelper.card(items(), { emphasis: [RequirementPart.Ui] })

    expect(card).toContain('- R1 (platform): statement of users log in with Google')
    expect(card).toContain('Platform note: The platform signs people in.')
    expect(card).toContain(`UI (look) ${REQUIREMENTS_CARD_EMPHASIS_TAG}: A green approve button.`)
    expect(card).toContain('Technical (architecture, data, packages): Keep tasks as planning cards. — npm packages: planning (backend)')
    expect(card).toContain('UX (behaviour and flow): Tasks open in a side panel.')
    expect(card).not.toContain('@owlmeans/')
    expect(card.indexOf('- R1')).toBeLessThan(card.indexOf('- R2'))
    expect(card.indexOf('- R2')).toBeLessThan(card.indexOf('- S1'))
  })

  test('the part-list form still filters, and no items render nothing', () => {
    expect(requirementsHelper.card(items(), [RequirementPart.Ui])).not.toContain('R1')
    expect(requirementsHelper.card([], { emphasis: [RequirementPart.Ui] })).toBe('')
    expect(requirementsHelper.card(items(), {})).not.toContain(REQUIREMENTS_CARD_EMPHASIS_TAG)
  })
})

describe('viable-common - analysis constants', () => {
  test('the new constants and the deprecated caps are exported from the barrel', () => {
    expect(barrel.REQUIREMENTS_CHUNK_CHARS).toBe(REQUIREMENTS_CHUNK_CHARS)
    expect(REQUIREMENTS_CHUNK_CHARS).toBe(6000)
    expect(REQUIREMENTS_REVIEW_THRESHOLD).toBe(80)
    expect(STORY_REQUIREMENTS_SOFT_MAX).toBe(6)
    expect([REQUIREMENTS_CAP, REQUESTED_USER_STORY_CAP, USER_STORY_SPLIT_CAP, SPEC_GROUPING_MAX]).toEqual([40, 12, 3, 24])
    expect(typeof barrel.requirementsHelper.reconcileIds).toBe('function')
  })
})

describe('viable-common - the approval gate advises a split past the review threshold', () => {
  const requirements = (count: number): StatedRequirement[] =>
    Array.from({ length: count }, (_, index) => item(`R${index + 1}`, `ask number ${index + 1}`))

  test('below the threshold no advice; at it the advice, never a changed verdict', () => {
    const below = ledgerHelper.approval(ledgerHelper.derive({ requirements: { version: 1, items: requirements(REQUIREMENTS_REVIEW_THRESHOLD - 1) }, cards: [] }))
    expect(below.advice).toBeUndefined()

    const at = ledgerHelper.approval(ledgerHelper.derive({ requirements: { version: 1, items: requirements(REQUIREMENTS_REVIEW_THRESHOLD) }, cards: [] }))
    expect(at.advice).toEqual(['split-project'])
    expect(at.ok).toBe(false)
    expect(at.open).toHaveLength(REQUIREMENTS_REVIEW_THRESHOLD)
  })
})
