import { cardsToolHelper } from './cards.js'
import { PROPOSAL_GIST_MAX, PROPOSAL_TITLE_MAX, PROPOSALS_DECIDE } from './proposals/consts.js'
import type { ProposalsToolHelper } from './proposals/types.js'

export const createProposalsToolHelper = (): ProposalsToolHelper => {
  /** One line, whatever the text carried: whitespace folded, cut at `max`. */
  const line = (text: string, max: number): string => {
    const folded = text.replace(/\s+/g, ' ').trim()

    return folded.length > max ? `${folded.slice(0, max - 1)}…` : folded
  }
  /** An ISO time as a person reads it: the date and the minute, UTC. */
  const when = (at: string): string => at.length >= 16 ? `${at.slice(0, 10)} ${at.slice(11, 16)} UTC` : at

  const open: ProposalsToolHelper['open'] = async (api, projectId) => {
    const proposals = api.project.proposals
    if (proposals == null) return null
    try {
      return await proposals.list(projectId)
    } catch (error) {
      // A platform older than the routes: no proposals, exactly as before.
      if (cardsToolHelper.routeMissing(error)) return null
      throw error
    }
  }

  const renderProposal: ProposalsToolHelper['renderProposal'] = proposal => [
    `Proposal ${proposal.messageId} · ${when(proposal.at)} · ${proposal.items.length} card(s):`,
    ...proposal.items.map(item => {
      const head = `  ${item.index} · ${item.type != null ? cardsToolHelper.wordOf(item.type) : 'type decided when created'}`
        + ` — ${line(item.title, PROPOSAL_TITLE_MAX)}`
      const gist = item.description != null && item.description.trim() !== '' ? `\n      ${line(item.description, PROPOSAL_GIST_MAX)}` : ''

      return head + gist
    }),
  ].join('\n')

  const renderOpen: ProposalsToolHelper['renderOpen'] = (view, empty) => view.proposals.length === 0
    ? empty
    : [
      `Open card proposals (${view.proposals.length}) — work a request read beside a running card proposed:`,
      ...view.proposals.map(renderProposal),
      PROPOSALS_DECIDE,
    ].join('\n')

  const cardLines = (cards: ReadonlyArray<{ code: string, title: string }>): string[] =>
    cards.map(card => `  ${card.code} — ${line(card.title, PROPOSAL_TITLE_MAX)}`)

  const renderAccepted: ProposalsToolHelper['renderAccepted'] = result => {
    if (result.state === 'accepted' && result.cards.length > 0) {
      return [
        `Created ${result.cards.length} card(s) as the user's own — none started:`,
        ...cardLines(result.cards),
        `next: card_status { "cardId": "${result.cards[0]!.id}" } — run_card starts one once the user agrees`,
      ].join('\n')
    }
    if (result.state === 'dismissed') return `Nothing was created: proposal ${result.messageId} was dismissed.`

    // Still open with no cards: another accept of the same proposal is filing them right now.
    return `Proposal ${result.messageId} is being filed by another accept right now — read list_cards or card_proposals`
      + ' in a moment; do not accept it again.'
  }

  const renderDismissed: ProposalsToolHelper['renderDismissed'] = result => result.state === 'accepted'
    ? [`Not dismissed: proposal ${result.messageId} was already accepted. Its cards:`, ...cardLines(result.cards)].join('\n')
    : `Proposal ${result.messageId} dismissed; nothing was created.`

  return { open, renderProposal, renderOpen, renderAccepted, renderDismissed }
}

export const proposalsToolHelper = createProposalsToolHelper()
