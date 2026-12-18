import { RequirementPart } from '../consts.js'

/** The heading of the card a stage's model reads. */
export const REQUIREMENTS_CARD_TITLE = 'Stated requirements this story must honour'

/** The line under the card's heading. */
export const REQUIREMENTS_CARD_INTRO = 'What the requester asked for in their own words. Every line below is a '
  + 'requirement this work must satisfy; never drop or soften one.'

/**
 * The line under the intro of a card rendered with `{ emphasis }`: every requirement is listed, and the
 * parts the reading step delivers are tagged.
 */
export const REQUIREMENTS_CARD_EMPHASIS_NOTE = 'Every requirement is listed with every part. The parts tagged '
  + '"(this step)" are the ones this step delivers; read the others too — they constrain the same work.'

/** The tag a card rendered with `{ emphasis }` puts after the title of a part the reading step delivers. */
export const REQUIREMENTS_CARD_EMPHASIS_TAG = '(this step)'

/** The label of a requirement's platform note on a card rendered with `{ emphasis }`. */
export const REQUIREMENTS_CARD_NOTE_TITLE = 'Platform note'

/** The `##` title each part is listed under, on the card and in `docs/requirements.md`. */
export const REQUIREMENT_PART_TITLES: Readonly<Record<RequirementPart, string>> = Object.freeze({
  [RequirementPart.Tech]: 'Technical (architecture, data, packages)',
  [RequirementPart.Ba]: 'Business rules',
  [RequirementPart.Ux]: 'UX (behaviour and flow)',
  [RequirementPart.Ui]: 'UI (look)',
})

/** The heading of the target's `docs/requirements.md`. */
export const REQUIREMENTS_FILE_TITLE = 'Stated requirements'

/** The line under that heading. */
export const REQUIREMENTS_FILE_INTRO = 'What the requester asked for, in their own words, and the stories that '
  + 'honour each requirement. The project\'s requirements come from its prompt (`R…`); a story a person '
  + 'typed carries its own (`S…`) under it.'

/**
 * The least share of the longer quote the shorter must cover for `reconcileIds`' containment fallback to keep an
 * id: a passage cut down to a fragment (a third of it or less) is a new ask, not the same one quoted shorter.
 */
export const REQUIREMENT_RECONCILE_MIN_SHARE = 1 / 3
