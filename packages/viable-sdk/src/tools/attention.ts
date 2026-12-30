import type { Workcard } from '@owlmeans/planning'
import { viableWorkHelper, workVerificationHelper } from '@owlmeans/viable-common'
import {
  ATTENTION_CARDS_MAX, ATTENTION_CARDS_READ, ATTENTION_READ_STATUSES, ATTENTION_STATUSES, ATTENTION_STATUS_WORDS,
  ATTENTION_TITLE_MAX, ATTENTION_WAIT_MS, ATTENTION_WARNING_MAX,
} from './attention/consts.js'
import { createAttentionMemory } from './attention/memory.js'
import type { ProjectAttention } from './attention/types.js'
import { cardsToolHelper } from './cards.js'
import { HANDOVER_EXEMPT } from './consts.local.js'
import { ToolHostKind } from './consts.js'
import { refusalHelper } from './refusal.js'
import type { ToolDeps } from './types.js'

export const makeProjectAttention = (deps: ToolDeps): ProjectAttention => {
  const memory = deps.attention ?? createAttentionMemory()

  const declares = deps.host.kind !== ToolHostKind.Http

  const carries: ProjectAttention['carries'] = tool => 'projectId' in tool.input && !HANDOVER_EXEMPT.has(tool.name)

  const rank = (card: Workcard): number => ATTENTION_STATUSES.indexOf(card.status ?? '')

  /** The cards to tell, or none while a run works on any card. A member goes unsaid where its container is told. */
  const waiting = async (projectId: string): Promise<Workcard[]> => {
    const { items } = await deps.api.planning.cards.list({
      ...cardsToolHelper.cardQuery(projectId), status: [...ATTENTION_READ_STATUSES], page: 0, size: ATTENTION_CARDS_READ,
    })
    if (items.some(card => viableWorkHelper.isRunning(card.status))) return []
    const cards = items.filter(card => rank(card) >= 0)
    const ids = new Set(cards.map(card => card.id))

    return cards.filter(card => !ids.has(viableWorkHelper.containerIdOf(card))).sort((left, right) => rank(left) - rank(right))
  }

  const factsOf = (card: Workcard): string => {
    const tally = workVerificationHelper.recordedTallyOf(card as never)
    const warning = (card.fields as { warning?: unknown } | undefined)?.warning
    const facts = [
      ...(tally != null && tally.gaps > 0 ? [`open gaps: ${tally.gaps}`] : []),
      ...(tally != null && tally.criteria > 0 ? [`criteria met: ${tally.passing} of ${tally.criteria}`] : []),
      ...(typeof warning === 'string' && warning.trim() !== ''
        ? [refusalHelper.refusalPhrase(warning).slice(0, ATTENTION_WARNING_MAX)]
        : []),
    ]

    return facts.length > 0 ? `\n      ${facts.join(' · ')}` : ''
  }

  const noteOf = (projectId: string, cards: readonly Workcard[]): string => {
    const named = cards.slice(0, ATTENTION_CARDS_MAX)
    const call = `{ "projectId": "${projectId}", "cardId": "<its code>" }`

    return [
      'ATTENTION — nothing is being built in this project, and these cards are not finished. Tell the user about them now,'
      + ' before going on:',
      ...named.map(card => `  ${card.code ?? card.id} · ${cardsToolHelper.wordOf(card.type)}`
        + ` · ${ATTENTION_STATUS_WORDS[card.status ?? ''] ?? card.status} — ${card.title.slice(0, ATTENTION_TITLE_MAX)}${factsOf(card)}`),
      ...(cards.length > named.length ? [`  and ${cards.length - named.length} more — list_cards shows them`] : []),
      `card_status ${call} says what is open in one and what to do next; run_card ${call} fixes a card's open gaps, or builds`
      + ' a failed one again. That spends credits: start it only when the user agrees.',
    ].join('\n')
  }

  const read = async (projectId: string): Promise<string | null> => {
    if (await memory.told(projectId)) return null
    const cards = await waiting(projectId)

    return cards.length > 0 && await memory.claim(projectId) ? noteOf(projectId, cards) : null
  }

  const added: ProjectAttention['added'] = async (args, result) => {
    const projectId = typeof args.projectId === 'string' ? args.projectId : deps.attached()
    if (projectId == null || result.isError === true) return result
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const attention = await Promise.race([
        read(projectId),
        new Promise<null>(resolve => { timer = setTimeout(() => { resolve(null) }, ATTENTION_WAIT_MS) }),
      ])

      return attention != null ? { ...result, attention } : result
    } catch (error) {
      // The tool's own answer is what was asked for: it never fails over this.
      deps.log(`the cards that wait for the user could not be read: ${refusalHelper.refusalMessage(error)}`)

      return result
    } finally {
      if (timer != null) clearTimeout(timer)
    }
  }

  return { carries, declares, added }
}
