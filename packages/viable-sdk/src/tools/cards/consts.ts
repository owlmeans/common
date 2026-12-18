import {
  VIABLE_BUGFIX_TYPE, VIABLE_FEATURE_TYPE, VIABLE_IMPROVEMENT_TYPE, VIABLE_SPEC_CARD_TYPE, VIABLE_TASK_TYPE, VIABLE_USER_STORY_TYPE, WorkRerunScope,
} from '@owlmeans/viable-common'
import type { CardTypeWord } from './types.js'

/** The type words `create_card` and `retype_card` take, `auto` first. */
export const CARD_TYPE_WORDS = ['auto', 'user-story', 'spec', 'feature', 'improvement', 'task', 'bugfix'] as const satisfies readonly CardTypeWord[]

/** The type words a card can be retyped to — every word but `auto`. */
export const CARD_RETYPE_WORDS = ['user-story', 'spec', 'feature', 'improvement', 'task', 'bugfix'] as const satisfies readonly CardTypeWord[]

/** Each explicit type word's planning type key. */
export const CARD_TYPE_KEYS: Readonly<Record<Exclude<CardTypeWord, 'auto'>, string>> = Object.freeze({
  'user-story': VIABLE_USER_STORY_TYPE,
  spec: VIABLE_SPEC_CARD_TYPE,
  feature: VIABLE_FEATURE_TYPE,
  improvement: VIABLE_IMPROVEMENT_TYPE,
  task: VIABLE_TASK_TYPE,
  bugfix: VIABLE_BUGFIX_TYPE,
})

/** How each planning type key is said. */
export const CARD_TYPE_NAMES: Readonly<Record<string, string>> = Object.freeze({
  [VIABLE_USER_STORY_TYPE]: 'user story',
  [VIABLE_SPEC_CARD_TYPE]: 'spec',
  [VIABLE_FEATURE_TYPE]: 'feature',
  [VIABLE_IMPROVEMENT_TYPE]: 'improvement',
  [VIABLE_TASK_TYPE]: 'task',
  [VIABLE_BUGFIX_TYPE]: 'bugfix',
})

/** How many cards one `list_cards` page holds by default. */
export const CARD_PAGE_SIZE = 25

/** The heading of a task's inputs inside its description — what the task run reads them under. */
export const CARD_INPUTS_HEADING = 'Inputs (names only — a secret is typed into the task\'s secure input, never here):'

/** The most inputs one `create_card` names. */
export const CARD_INPUTS_MAX = 32

/** The longest note one input carries. */
export const CARD_INPUT_NOTE_MAX = 256

/** What a request triage answers when the connector holds no answer yet — the platform is still filing. */
export const REQUEST_ANSWER_MS = 38_000

/** What `create_card` and `update_card` say about the links in a card's text (and the listings' descriptions). */
export const CARD_REFERENCES_READ = 'Links, "search online" requests and npm packages in its text are read when the card'
  + ' STARTS, never before.'

/** What `modify_project` says about the links in a request (and the listing's description). */
export const REQUEST_REFERENCES_READ = 'Links, "search online" requests and npm packages in the request are read when the'
  + ' platform reads it.'

/** What a card write adds when its text holds a link or a "search online" request the platform will read. */
export const CARD_REFERENCES_MARKED = 'Its links, "search online" requests and npm packages are read when the card'
  + ' starts; card_materials shows what came of them.'

/** What a card write adds when the platform refused to mark its text for reading — the write itself stands. */
export const CARD_REFERENCES_UNMARKED = 'Note: the card was written, but its links will not be read when it starts:'

/** What the cards tools say on a platform older than their routes. */
export const CARDS_UNSUPPORTED = 'This platform does not serve the cards tools yet (it is older than them). Use the'
  + ' story tools — list_stories, create_story, develop_story — for user stories; specs, features, improvements and'
  + ' tasks become available once the platform is updated.'

/** What `run_card { develop_only: true }` says on a platform older than its route — nothing was started. */
export const DEVELOP_ONLY_UNSUPPORTED = 'Not started: this platform cannot start a card without its browser tests yet (it is'
  + ' older than that). run_card without develop_only starts it with them.'

/** What `run_card`'s `develop_only` argument tells the model. */
export const DEVELOP_ONLY_INPUT = 'true to design (where needed) and build the card without writing or running its browser'
  + ' tests — the web application\'s Develop only. Only for a planned, design-failed, designed or failed card; leave it'
  + ' out to start it with its browser tests.'

/** How long a shown Run all proposal is applied as is by `run_all_cards { confirm: true }` (30 minutes). */
export const CARDS_PLAN_MEMO_MS = 30 * 60_000

/** The scopes `rerun_card` takes — the wire values: `failed`, then `unfinished`. */
export const CARD_RERUN_SCOPES = [WorkRerunScope.Failed, WorkRerunScope.Unfinished] as const

/** How a re-run's scope is said of the cards it builds. */
export const CARD_RERUN_WORDS: Readonly<Record<WorkRerunScope, string>> = Object.freeze({
  [WorkRerunScope.Failed]: 'failed',
  [WorkRerunScope.Unfinished]: 'unfinished',
})

/**
 * How `repair_card`'s answer goes on once the platform accepted a repair: it runs detached (the project's fix, then
 * the card's restart), so it is followed, never repeated.
 */
export const CARD_REPAIR_FOLLOW = ' Do not call repair_card again while it works: project_activity follows the repair, and'
  + ' card_status shows the card once its design or its start begins again.'

/** What a blocked card's `next:` offers: the repair — `run_card` alone would fail the same way. */
export const CARD_REPAIR_NEXT = 'fixes the project\'s code its design is blocked by, then starts it again (run_card alone'
  + ' fails the same way) — after a repair was accepted, project_activity follows it instead'

/** How many names of one kind (screens, components, entities, endpoints) `card_design` prints before `+n more`. */
export const CARD_DESIGN_NAMES_MAX = 12

/** How many documents of one category `card_design` reads to find the current one (the kept revisions fit). */
export const CARD_DOCUMENT_PAGE = 16
