import type { Specification, Workcard, WorkcardQuery } from '@owlmeans/planning'
import type {
  AnyViableWorkCard, ConnectCardStatus, ConnectCardsPlanView, ConnectCardsRepairView, ConnectCardsRerunView, ConnectCardsTogetherView,
  ConnectRequestView,
  ContainerSummary, WorkcardBatchView, WorkcardLearnedFact,
} from '@owlmeans/viable-common'
import type { ConnectorApi } from '../../types.js'
import type { ToolDeps } from '../types.js'

/** The type words a cards tool takes — the planning type keys a parent never has to spell. */
export type CardTypeWord = 'auto' | 'user-story' | 'spec' | 'feature' | 'improvement' | 'task' | 'bugfix'

/** What `list_cards` narrows a project's cards by. */
export interface CardFilter {
  /** A planning type key. */
  type?: string
  status?: string
  /** A container's id: its members only. */
  container?: string
}

/** One input a task names in `create_card` — never a value. */
export interface CardInput {
  name: string
  secret: boolean
  note?: string
}

/** A card's current design, small enough to read: the names it decides and what its development learned. */
export interface CardDesignDigest {
  /** The design document's revision. */
  revision?: number
  /** Screen names. */
  screens: string[]
  /** Component names. */
  components: string[]
  /** Entity names. */
  entities: string[]
  /** Endpoint aliases. */
  endpoints: string[]
  /** The codes of the user stories a container's run design builds together; empty for one card's design. */
  units: string[]
  /** What the development learned that the design did not say, oldest first. */
  learned: WorkcardLearnedFact[]
}

/** What `card_design` reads: the card, its design and — for a spec or a feature — its overview. */
export interface CardDesignView {
  projectId: string
  card: AnyViableWorkCard
  /** The card's current design; absent while none is written (or it is unreadable). */
  design?: CardDesignDigest
  /** The shape version of a stored design the platform no longer reads — set instead of `design`. */
  outdated?: number
  /** A container's overview (its `summary` document); absent for a leaf and while none is written. */
  summary?: ContainerSummary
}

/** What a create files: the planning type key, and whether the type check decides it (`auto`). */
export interface CardTypeChoice {
  type: string
  auto: boolean
}

/**
 * The cards tools' reading of work cards of every type — the type words, the queries, the card a
 * reference names, and the words every cards answer is printed in.
 */
export interface CardsToolHelper {
  /** The planning type key and the auto mark a type word stands for (`auto` files a user story the type check fits). */
  typeOf: (word: string) => CardTypeChoice
  /** How a planning type key is said: `spec`, `feature`, `user story`, `improvement`, `task`. */
  wordOf: (type: string) => string
  /** The planning query for a project's work cards (or one container's members), narrowed by the filter. */
  cardQuery: (projectId: string, filter?: CardFilter) => WorkcardQuery
  /**
   * The work card of ANY type a tool's `cardId` names — its code or its id, a code also tried
   * uppercased; never a card of another project.
   *
   * @throws {ProjectWorkcardNotFound}
   */
  resolveCard: (deps: Pick<ToolDeps, 'api'>, projectId: string, ref: string) => Promise<AnyViableWorkCard>
  /**
   * A card's description as filed: the person's text, then a task's inputs as a list a task run reads —
   * each name, whether it is a secret (typed later into the task's secure input) and its note. Never a value.
   */
  describe: (description: string | undefined, inputs?: readonly CardInput[]) => string | undefined
  /** One page of cards as lines — `code · type · status[ · in <container>]` over the title. */
  renderCards: (items: readonly Workcard[], page: number, total: number, containers?: ReadonlyMap<string, string>) => string
  /** One card's status — the card, its members, plan, proposals, a task's inputs and run — ending in the next action. */
  renderStatus: (status: ConnectCardStatus) => string
  /** Run all's proposal, with the exact call that runs it. */
  renderPlan: (projectId: string, view: ConnectCardsPlanView) => string
  /** Run together's answer, in one line (the spec's status follows it). */
  renderTogether: (view: ConnectCardsTogetherView) => string
  /** Run all's batch, started. */
  renderRunAll: (view: WorkcardBatchView) => string
  /** A container's re-run, started: the card, the scope and how many of its cards it builds (its status follows it). */
  renderRerun: (view: ConnectCardsRerunView, card: Pick<Workcard, 'type' | 'code' | 'id'>) => string
  /** A blocked card's repair, accepted (it runs detached: followed, never repeated) or not (its status follows it). */
  renderRepair: (view: ConnectCardsRepairView, card: Pick<Workcard, 'type' | 'code' | 'id'>) => string
  /** What a triaged request became: the cards filed, the start, or the free flight under way. */
  renderRequest: (view: ConnectRequestView) => string
  /** Whether a failure is a platform older than the cards routes (a bare 404 naming no incident). */
  routeMissing: (error: unknown) => boolean
  /**
   * After a card's text was written: when the text holds a link or a "search online" request
   * (`referenceScanHelper.scan`), the card is marked to have it read at its start (`cards.references`,
   * `readReferences: true`). Answers the line to add to the tool's answer — `null` when the text holds
   * neither, when the connector has no such member or when the platform is older than the route (a bare
   * 404); any other failure is a note, never a failure of the write.
   */
  markReferences: (deps: Pick<ToolDeps, 'api' | 'log'>, projectId: string, cardId: string, text: string) => Promise<string | null>
  /**
   * The current document of one category under a card — read over the planning card LIST (kind
   * `specification`, parent the card), the route every platform serves a connector; the highest revision
   * wins. `null` when the card has none.
   */
  currentDocument: (deps: Pick<ToolDeps, 'api'>, cardId: string, category: string) => Promise<Specification | null>
  /**
   * The card's design view: its `design` document digested, and a container's `summary` document. A
   * document that does not parse reads as absent; a design of another shape version is reported as such.
   */
  designOf: (deps: Pick<ToolDeps, 'api'>, projectId: string, card: AnyViableWorkCard) => Promise<CardDesignView>
  /** The design view as lines — the card, the design digest, what was learned, a container's overview, the next action. */
  renderDesign: (view: CardDesignView) => string
}

/**
 * The Run all proposal a connector last showed for a project — bound to ONE `ConnectorApi`
 * (`cardsPlanMemoOf(api)`), so `run_all_cards { confirm: true }` applies exactly the placement the user
 * agreed to on a host that stays; a host that answers one request and forgets plans again.
 */
export interface CardsPlanMemo {
  remember: (projectId: string, view: ConnectCardsPlanView) => void
  /** The proposal shown for the project within `CARDS_PLAN_MEMO_MS`, else `null`. */
  recall: (projectId: string) => ConnectCardsPlanView | null
  forget: (projectId: string) => void
}

/** What makes a plan memo — the API it serves. */
export interface CardsPlanMemoFactory {
  (api: ConnectorApi): CardsPlanMemo
}
