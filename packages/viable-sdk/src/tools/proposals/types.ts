import type { ConnectProposal, ConnectProposalResult, ConnectProposalsView } from '@owlmeans/viable-common'
import type { ConnectorApi } from '../../types.js'

/**
 * How the connector's tools speak about the cards a request PROPOSED — a request made while a card run holds the
 * project is read beside it, read-only, and the work it finds is proposed as cards, never filed. The person decides:
 * the tools show a proposal and file only what the person confirmed.
 */
export interface ProposalsToolHelper {
  /**
   * The project's open proposals — `null` when this connector API or the platform offers none (a host's own API
   * without the member, or a bare 404 of a platform older than the routes). Any other refusal is thrown.
   */
  open: (api: ConnectorApi, projectId: string) => Promise<ConnectProposalsView | null>
  /** One proposal as a parent reads it: its id and when, then each card `index · type — title` and its gist. */
  renderProposal: (proposal: ConnectProposal) => string
  /**
   * The open proposals with what to do with them — show them to the person, accept only what they confirm.
   * `empty` when there are none.
   */
  renderOpen: (view: ConnectProposalsView, empty: string) => string
  /** What an accept answered: the cards created as the person's own (none started), or why nothing was. */
  renderAccepted: (result: ConnectProposalResult) => string
  /** What a dismiss answered: dismissed, or the cards an earlier accept already created. */
  renderDismissed: (result: ConnectProposalResult) => string
}
