import { GAP_ACTING_ANSWERS, GAP_QUESTION_PREFIX, GAP_SHAPING_FIXES } from './consts.js'
import type { CardGapsDocument, Gap } from './types.js'
import type { GapQuestionHelper } from './questions/types.js'

export const createGapQuestionHelper = (): GapQuestionHelper => {
  const idOf: GapQuestionHelper['idOf'] = (card, proposal, at) =>
    [GAP_QUESTION_PREFIX, card, proposal, ...(at != null ? [Date.parse(at).toString(36)] : [])].join(':')

  const cardOf: GapQuestionHelper['cardOf'] = question => {
    const [prefix, card, proposal] = question.split(':')

    return prefix === GAP_QUESTION_PREFIX && card != null && card !== '' && proposal != null ? card : null
  }

  const gapsOf = (document: CardGapsDocument | null | undefined): Gap[] => Array.isArray(document?.gaps) ? document.gaps : []

  const within = (scope: readonly string[] | undefined) => (gap: Gap): boolean => scope == null || scope.includes(gap.id)

  const waiting: GapQuestionHelper['waiting'] = gap =>
    gap.status === 'open' && gap.proposal?.question != null && gap.proposal.question.answer == null

  const acting: GapQuestionHelper['acting'] = gap => gap.status === 'open'
    && gap.proposal?.question?.answer != null && GAP_ACTING_ANSWERS.includes(gap.proposal.question.answer)

  const decided: GapQuestionHelper['decided'] = gap =>
    gap.status === 'open' && gap.proposal != null && (gap.proposal.question == null || acting(gap))

  const kept: GapQuestionHelper['kept'] = gap => gap.status === 'open' && gap.proposal?.question?.answer === 'keep'

  const same = (one: string | null | undefined, other: string | null | undefined): boolean => one != null && one === other

  /**
   * Whether the answer `question` waits for would change what `gap`'s fix is built against: its criterion, its
   * requirement, or its slice — but a criterion only ADDED to the slice changes nothing an existing fix is built against
   * (it is built after its own answer), so that one holds back only a fix of its own criterion.
   */
  const shapes = (question: Gap, gap: Gap): boolean => {
    const asked = question.proposal!
    const fix = gap.proposal!

    return GAP_SHAPING_FIXES.includes(asked.kind) && fix.kind !== 'waive'
      && ((asked.adds !== true && same(asked.slice, fix.slice)) || same(asked.criterion, fix.criterion) || same(asked.requirement, fix.requirement))
  }

  const open: GapQuestionHelper['open'] = (document, scope) => gapsOf(document).filter(gap => waiting(gap) && within(scope)(gap))

  const due: GapQuestionHelper['due'] = (document, scope) => {
    const questions = open(document)

    return gapsOf(document).filter(gap => decided(gap) && within(scope)(gap) && !questions.some(question => shapes(question, gap)))
  }

  const answer: GapQuestionHelper['answer'] = (document, answers, { at, settled = false }) => {
    const given = new Map(answers.map(one => [one.question, one.answer]))
    const answered: string[] = []
    const taken = new Set<string>()
    const gaps = gapsOf(document).map(gap => {
      const question = gap.status === 'open' ? gap.proposal?.question : undefined
      const value = question != null ? given.get(question.id) : undefined
      if (question == null || value == null || !question.options.some(option => option.value === value)) return gap
      if (settled && acting(gap)) return gap
      answered.push(gap.id)
      taken.add(question.id)

      return { ...gap, proposal: { ...gap.proposal!, question: { ...question, answer: value, answeredAt: at } } }
    })

    return {
      document: answered.length > 0 ? { ...document, gaps } : document, answered,
      refused: [...given.keys()].filter(id => !taken.has(id)),
    }
  }

  /** A gap without the engine's parts: what a restoration proposed and what it induced. */
  const bare = ({ proposal: _, induction: __, ...gap }: Gap): Gap => gap

  const withoutProposals: GapQuestionHelper['withoutProposals'] = document => ({ ...document, gaps: gapsOf(document).map(bare) })

  const withProposalsOf: GapQuestionHelper['withProposalsOf'] = (document, stored) => {
    const held = new Map(gapsOf(stored).map(gap => [gap.id, gap]))

    return {
      ...document,
      gaps: gapsOf(document).map(gap => {
        const { proposal, induction } = held.get(gap.id) ?? {}

        return { ...bare(gap), ...(proposal != null ? { proposal } : {}), ...(induction != null ? { induction } : {}) }
      }),
    }
  }

  return { idOf, cardOf, waiting, decided, acting, kept, open, due, answer, withoutProposals, withProposalsOf }
}

export const gapQuestionHelper = createGapQuestionHelper()
