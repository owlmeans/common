import type { TaskOperationKind, TaskOperationStatus, TriageKind } from '../../work/consts.js'
import type { LooseCardAssignment, WorkPlan, WorkProposal } from '../../work/types.js'
import type { CONNECT_PROPOSAL_STATES, ConnectWaitReason } from '../consts.js'
import type { InquiryPayload } from '../ops/types.js'
import type { ConnectRunStatus } from '../project/types.js'
import type { WorkRerunScope } from '../../planning/consts.js'

/**
 * Run together through the connector (`connect.cards.together`) — the web's own body: the selected
 * cards (ids) become ONE new spec's members, and `start` starts the spec as the person's Start.
 */
export interface ConnectCardsTogetherBody {
  /**
   * The cards to build together, by id — each a work card of the project in no container that is not running:
   * planned, design-failed, designed or failed.
   */
  cards: string[]
  /** Start the new spec at once (its gate's non-consuming check first). */
  start?: boolean
  /** The new spec's title; drawn from its members when absent. */
  title?: string
  /** An idempotency key: a repeated request files no second spec. Drawn from the selection when absent. */
  key?: string
}

/** What Run together did: the spec filed (or found again), its members, whether it was started. */
export interface ConnectCardsTogetherView {
  spec: string
  code?: string
  members: string[]
  started: boolean
}

/** One card as Run all's proposal names it. */
export interface ConnectCardsPlanCard {
  id: string
  code: string
  type: string
  title: string
}

/**
 * Run all's proposal (`connect.cards.plan`): where each loose planned card goes — the existing
 * containers in the order they run, the new spec after them, the cards that run on their own last —
 * with the cards and containers it names. Nothing is written by it.
 */
export interface ConnectCardsPlanView {
  assignment: LooseCardAssignment
  loose: ConnectCardsPlanCard[]
  containers: ConnectCardsPlanCard[]
}

/** Run all (`connect.cards.runAll`): the assignment the person accepted, applied, then one batch. */
export interface ConnectCardsRunAllBody {
  assignment: LooseCardAssignment
}

/**
 * Re-run a container's members (`connect.cards.rerun`) — the web's card menu body: the container (a
 * spec, a feature) is started as the person's own Start for exactly the members `scope` names.
 */
export interface ConnectCardsRerunBody {
  /** The container, by id. */
  card: string
  /** `failed` — only the failed members; `unfinished` — every member not completed. */
  scope: WorkRerunScope
}

/** What a re-run did: the container started, the members its run builds (ids), and the scope. */
export interface ConnectCardsRerunView {
  card: string
  code?: string
  scope: WorkRerunScope
  members: string[]
  started: boolean
}

/**
 * Repair project (`connect.cards.repair`) — the web's own body (`CardRepairArgs`): a failed work card whose
 * design was refused with a design-repair lead (`design-repair:blocked` / `design-repair:unresolved` in its
 * warning). A free-flight run fixes the project's code from a fresh audit, then the card's last assignment
 * (its Design or its Start) starts again as the person's own.
 */
export interface ConnectCardsRepairBody {
  /** The card, by id. */
  card: string
}

/** What Repair project did: the card it took and whether the platform accepted the repair (it runs detached). */
export interface ConnectCardsRepairView {
  card: string
  code?: string
  accepted: boolean
}

/**
 * Develop only (`connect.cards.developOnly`) — the web's Start ▾ Develop only: the card's own `start` on the person's
 * planning scope, carrying `fields.e2e: false`, so its run designs (where it needs to) and builds it and writes no
 * browser tests. Only a card a person starts to BUILD — planned, design-failed, designed or failed.
 */
export interface ConnectCardsDevelopOnlyBody {
  /** The card, by id. */
  card: string
}

/** What Develop only started: the card and whether its start committed. */
export interface ConnectCardsDevelopOnlyView {
  card: string
  code?: string
  started: boolean
}

/** Where one run of a card stands (`connect.cards.flow`): the steps behind it, the one it is at, those ahead. */
export interface ConnectCardFlowRun {
  runId: string
  /** The run this one is a part of. */
  parent?: string
  flow: string
  /** The app of the project it works on, when the project has several. */
  app?: string
  status: string
  completed: string[]
  pending: string[]
  current?: string
  failedAt?: string
  /** The question it waits on: `next_question` reads it. */
  question?: string
  startedAt: string
  updatedAt: string
}

/** The runs of a card, oldest first — the design, the development and the tests each their own. */
export interface ConnectCardFlow {
  card: string
  runs: ConnectCardFlowRun[]
}

/** The card a card route addresses, under its project. */
export interface ConnectCardParams {
  id: string
  cardId: string
}

/** A work card in a list — a container's member, a filed card. */
export interface ConnectCardBrief {
  id: string
  code: string
  /** The planning type key (`viable:user-story`, `viable:spec-card`, `viable:feature`, …). */
  type: string
  title: string
  status: string
}

/**
 * One input a task names — a configuration variable or a secret — and whether a value is set.
 * NEVER a value: a secret is typed into the task's secure input in the web application.
 */
export interface ConnectCardInput {
  name: string
  kind: TaskOperationKind.Variable | TaskOperationKind.Secret
  /** Where the task's operation for it stands. */
  status: TaskOperationStatus
  /** A non-empty value is stored for the name. */
  set: boolean
}

/**
 * One work card of any type composed with what a parent needs about it (`connect.cards.status`):
 * the card, a container's members, its plan and open proposals, a task's inputs as set or missing
 * with the link to its secure input, and the card's own run.
 */
export interface ConnectCardStatus {
  projectId: string
  card: ConnectCardBrief & {
    intrinsic: string
    description?: string
    warning?: string
    /** The container (a spec or a feature) the card is a member of. */
    container?: string
    /** Who decided the type — `person` or `model`. */
    typeBy?: string
  }
  /** A container's members, in board order. */
  members?: ConnectCardBrief[]
  /** The card's plan document — a spec's member order and shared decisions, a planned run's steps. */
  plan?: WorkPlan
  /** The card's proposals still open — accepted or dismissed through `update_card`. */
  proposals?: WorkProposal[]
  /** A task's inputs — names and whether each is set, never a value. */
  inputs?: ConnectCardInput[]
  /** Where the person types a task's secrets: the card's Task inputs tab in the web application. */
  inputsUrl?: string
  /** The card's own run (`story:` / `spec:` / `work:` / `task:` `<cardId>`). */
  run?: ConnectRunStatus
  waitingFor?: ConnectWaitReason
  pendingInquiry?: InquiryPayload
  updatedAt: string
}

/** A card a request filed. */
export interface ConnectRequestCard {
  id: string
  code: string
  type: string
  title: string
}

/** The person's gated start a request asked for, once the cards were filed. */
export interface ConnectRequestStart {
  /** The card started — the spec when one was filed, else the one card. */
  card: string
  started: boolean
  /** The refusal's marker when the start was refused (the balance, the plan, a run already going). */
  refusal?: string
}

/**
 * What a request (`connect.project.request`) became: a question answered by reading, a small fix the
 * agent makes now, or cards filed as the person's own — and, when asked, the start of the filed work.
 */
export interface ConnectRequestView {
  kind: TriageKind
  /** The cards filed — `card` only. */
  cards?: ConnectRequestCard[]
  /** The start the request asked for (`runNow`) — `card` only. */
  start?: ConnectRequestStart
}

/** Kept as a type: a union of where a proposal stands (`CONNECT_PROPOSAL_STATES`). */
export type ConnectProposalState = typeof CONNECT_PROPOSAL_STATES[number]

/** One card a proposal holds — a draft until the person accepts it. */
export interface ConnectProposalItem {
  /** Its place in the proposal — what an accept names. */
  index: number
  /** The work type key (`viable:bugfix`, …); absent — the type check decides when it is created. */
  type?: string
  title: string
  description?: string
}

/**
 * One OPEN proposal: the cards a request read beside a running card run proposed — nothing was filed. The
 * person accepts all or some of them (`connect.project.proposals.accept`) or dismisses it.
 */
export interface ConnectProposal {
  /** The proposal's id — what an accept or a dismiss names. */
  messageId: string
  /** When it was proposed (ISO). */
  at: string
  items: ConnectProposalItem[]
}

/** `connect.project.proposals.list`: the project's open proposals, newest first (at most `CONNECT_PROPOSALS_LIST_MAX`). */
export interface ConnectProposalsView {
  projectId: string
  proposals: ConnectProposal[]
}

/** The project and one of its proposals. */
export interface ConnectProposalParams {
  id: string
  messageId: string
}

/** `connect.project.proposals.accept`'s body: the cards picked, by index — absent: every one. */
export interface ConnectProposalsAcceptBody {
  items?: number[]
}

/** A card an accepted proposal created. */
export interface ConnectProposalCard {
  id: string
  code: string
  title: string
}

/** What an accept or a dismiss answers: where the proposal stands and the cards it created (none unless accepted). */
export interface ConnectProposalResult {
  messageId: string
  state: ConnectProposalState
  cards: ConnectProposalCard[]
}
