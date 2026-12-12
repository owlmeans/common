/** What the proposal tools say on a platform (or a host's own API) older than the proposal routes. */
export const PROPOSALS_UNSUPPORTED = 'This platform does not offer card proposals yet (it is older than them): a request'
  + ' made while a card runs is refused there until the run ends, and nothing is proposed.'

/** How a request read beside a running card run is explained — the tools' descriptions and the request's addendum. */
export const PROPOSALS_BESIDE_RUN = 'While a card runs, a request is read beside it and changes nothing: a question is'
  + ' answered, and any work it finds is PROPOSED as cards (card_proposals) — never filed.'

/** What a parent is told to do with an open proposal: the person decides, never the parent. */
export const PROPOSALS_DECIDE = 'Nothing was filed. SHOW these proposals to the user and ask which cards they want. Only'
  + ' with their yes call accept_card_proposals { "messageId": …, "items": [the indexes they chose — left out: every'
  + ' card], "confirm": true }; when they decline, dismiss_card_proposals { "messageId": …, "confirm": true }. Never'
  + ' accept or dismiss on your own. A created card starts only when the user runs it.'

/** What an accept sent without the person's yes answers — nothing created. */
export const ACCEPT_UNCONFIRMED = 'Not done. A proposal becomes cards only on the user\'s decision: show its cards to'
  + ' the user (card_proposals lists them) and call accept_card_proposals again with confirm: true — and items, the'
  + ' indexes of the cards they chose — only after they agreed.'

/** What a dismiss sent without the person's yes answers — nothing changed. */
export const DISMISS_UNCONFIRMED = 'Not done. Dismissing a proposal drops its cards for good: show them to the user and'
  + ' call dismiss_card_proposals again with confirm: true only after they declined them.'

/** The longest gist of one proposed card a listing prints. */
export const PROPOSAL_GIST_MAX = 240

/** The longest title of one proposed card a listing prints. */
export const PROPOSAL_TITLE_MAX = 160
