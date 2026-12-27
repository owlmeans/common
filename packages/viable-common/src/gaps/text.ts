import type { EvidenceRef } from '../acceptance/types.js'
import { textUtils } from '../utils/text.js'
import { GAP_CAUSE_OF_KIND, GAP_NOTE_CHARS, GAP_TITLE_CHARS } from './text/consts.js'
import { GAP_FILLED_NOTES, GAP_NO_EVIDENCE_NOTE, GAP_NOTE_RECORD, GAP_STATE_NOTE, GAP_TOLD_EVIDENCE } from './text/consts.local.js'
import type { GapGroup, GapTextHelper } from './text/types.js'
import type { Gap, GapCause, GapCauseKind } from './types.js'

export const createGapTextHelper = (): GapTextHelper => {
  const flat = (text: string | null | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim()

  const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

  /** The text up to its first sentence end — a mark followed by the end or by anything but a lowercase letter. */
  const firstSentence = (text: string): string => /^.*?(?:[.!?](?=\s+\P{Ll}|$)|[。！？])/u.exec(text)?.[0] ?? text

  const sentence = (text: string): string => /[.!?…。！？]$/u.test(text) ? capital(text) : `${capital(text)}.`

  /** What the gap leaves unmet, inside a sentence. */
  const subjectOf = (gap: Gap): string => {
    if (gap.criterion != null) return `criterion ${gap.criterion}`

    return gap.requirement != null ? `requirement ${gap.requirement}` : 'this card'
  }

  const causeKindOf = (gap: Gap): GapCauseKind => {
    if (gap.kind !== 'failing-test') return GAP_CAUSE_OF_KIND[gap.kind]
    if (gap.evidence.some(evidence => evidence.kind === 'test')) return 'test'

    return gap.evidence.some(evidence => evidence.kind === 'exploration') ? 'check' : GAP_CAUSE_OF_KIND[gap.kind]
  }

  /** The evidence the cause rests on: the test or the check that failed, else the first recorded. */
  const evidenceOf = (gap: Gap, kind: GapCauseKind): EvidenceRef | undefined => {
    const shows = kind === 'test' ? 'test' : kind === 'check' ? 'exploration' : undefined

    return gap.evidence.find(evidence => evidence.kind === shows) ?? gap.evidence[0]
  }

  /** A test's own name — what follows its file in the runner's address (`<file> > <name>`). */
  const testNameOf = (evidence: EvidenceRef | undefined): string | undefined => {
    const at = evidence?.kind === 'test' ? evidence.ref.indexOf(' > ') : -1

    return at > 0 ? flat(evidence!.ref.slice(at + 3)) : undefined
  }

  /** A gap nothing shows but the word of the person who reported it. */
  const isReported = (gap: Gap): boolean => gap.by === 'person' && gap.evidence.length === 0

  const leadOf = (gap: Gap, kind: GapCauseKind, evidence: EvidenceRef | undefined): string => {
    const subject = subjectOf(gap)
    if (isReported(gap)) return `A person reported a gap in ${subject}.`
    const name = testNameOf(evidence)
    switch (kind) {
      case 'design': return `The design does not agree with what ${subject} asks for.`
      case 'capability': return `${capital(subject)} needs a capability the application does not have.`
      case 'unbuilt': return `A part ${subject} needs was not built.`
      case 'test': return name != null ? `The test "${name}" fails for ${subject}.` : `A test of ${subject} fails.`
      case 'check': return `The check of ${subject} in the running application did not pass.`
      case 'decision': return `${capital(subject)} waits for a decision of yours.`
      case 'outage': return `A service ${subject} depends on did not answer.`
      case 'circle': return `The agent worked on ${subject}, made no more progress and stopped.`
      case 'finding': return `A review of the code found a problem with ${subject}.`
    }
  }

  /**
   * The note somebody wrote, without the file name an earlier note opened with; empty — nobody wrote one, or it is one
   * filled in here before. What a person reported is theirs, word for word.
   */
  const writtenNoteOf = (gap: Gap): string => {
    if (gap.by === 'person') return gap.note ?? ''
    const note = (gap.note ?? '').replace(GAP_NOTE_RECORD, '')

    return GAP_FILLED_NOTES.includes(flat(note)) ? '' : note
  }

  /** What was seen, in one sentence: the evidence's excerpt, or the note of a gap that has nothing else recorded. */
  const seenOf = (gap: Gap, evidence: EvidenceRef | undefined): string =>
    textUtils.clip(firstSentence(flat(evidence != null ? evidence.excerpt : writtenNoteOf(gap))), GAP_NOTE_CHARS)

  const causeOf = (gap: Gap): GapCause => {
    const kind = causeKindOf(gap)
    const evidence = evidenceOf(gap, kind)
    const lead = leadOf(gap, kind, evidence)
    const seen = seenOf(gap, evidence)
    const ref = evidence != null ? { ref: evidence.ref } : {}
    if (seen === '') return { kind, text: lead, ...ref }

    // A sentence about this very case says more than its kind does, so it comes first; raw output comes after.
    return evidence == null || GAP_TOLD_EVIDENCE.includes(evidence.kind)
      ? { kind, text: `${sentence(seen)} ${lead}`, ...ref }
      : { kind, text: `${lead} It reports: ${sentence(seen)}`, ...ref }
  }

  /** What closes a failing test: the application, or the test — the one the evidence names. */
  const testFixOf = (gap: Gap, where: string): string => {
    const subject = subjectOf(gap)
    const kind = causeKindOf(gap)
    if (kind === 'check') return `Correct the application${where} until the check of ${subject} passes in the running application.`
    if (kind !== 'test') return `Correct what the review of ${subject} found${where}.`
    const name = testNameOf(evidenceOf(gap, kind))

    return name != null
      ? `Correct the application until the test "${name}" passes, or correct the test if it asks for something ${subject} does not.`
      : `Correct the application until the test of ${subject} passes, or correct the test if it asks for something else.`
  }

  const fixOf = (gap: Gap): string => {
    const subject = subjectOf(gap)
    const file = gap.owner?.files[0]
    const where = file != null ? ` in ${file}` : ''
    switch (gap.kind) {
      case 'conflict': return `Decide which side is right, then change the design or the wording${where} until both say the same about ${subject}.`
      case 'capability': return `Provide the capability ${subject} needs, or decide to go without it and waive this gap.`
      case 'missing-artifact': return `Build the missing part ${subject} needs${where}.`
      case 'failing-test': return testFixOf(gap, where)
      case 'decision-needed': return `Answer the question, or write here how ${subject} should be settled.`
      case 'stall': return `Try ${subject} again${where} in another way than before, or write here how it should work.`
    }
  }

  /** The evidence says itself what was seen, and its address is the engine's own: the note repeats neither. */
  const noteOf = (gap: Gap): string => gap.evidence.length === 0 ? GAP_NO_EVIDENCE_NOTE : GAP_STATE_NOTE[gap.status]

  const filled = (text: string | null | undefined): text is string => flat(text) !== ''

  const edited: GapTextHelper['edited'] = gap => gap.editedBy === 'person'

  const complete: GapTextHelper['complete'] = gap => {
    const cause = gap.cause ?? causeOf(gap)
    const note = writtenNoteOf(gap)
    // A text the person emptied is their answer too: nothing is written in its place.
    const words = edited(gap) ? {} : {
      proposedFix: filled(gap.proposedFix) ? gap.proposedFix : fixOf(gap),
      note: filled(note) ? note : noteOf(gap),
    }

    return {
      ...gap,
      title: filled(gap.title) ? gap.title : textUtils.clip(firstSentence(flat(cause.text)).replace(/\.$/, ''), GAP_TITLE_CHARS),
      cause,
      ...words,
    }
  }

  const titleOf: GapTextHelper['titleOf'] = gap => complete(gap).title!

  const groups: GapTextHelper['groups'] = gaps => {
    const byId = new Map(gaps.map(gap => [gap.id, gap]))
    const rootOf = (gap: Gap): Gap | undefined => {
      const root = gap.cause?.root != null ? byId.get(gap.cause.root) : undefined

      return root === gap ? undefined : root
    }
    /** An odd number of steps to the top, or to the circle the chain runs into, makes a child: its own root is then none. */
    const isChild = (gap: Gap): boolean => {
      const walked: Gap[] = []
      let at: Gap | undefined = gap
      while (at != null && !walked.includes(at)) {
        walked.push(at)
        at = rootOf(at)
      }

      return (at != null ? walked.indexOf(at) : walked.length - 1) % 2 === 1
    }
    const children = new Set(gaps.filter(isChild))

    return gaps.filter(gap => !children.has(gap)).map((root): GapGroup => ({
      root, children: gaps.filter(gap => children.has(gap) && rootOf(gap) === root),
    }))
  }

  return { complete, edited, titleOf, groups }
}

export const gapTextHelper = createGapTextHelper()
