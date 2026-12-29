import type { BentoFragmentKind, LandingAnchor, LandingGateFieldKind, LandingSlot } from './types.js'

/**
 * The shapes a drawn widget can take.
 *
 * A CLOSED set, and deliberately small: each value maps to one pre-built sketch primitive in the
 * target's template, so a value nothing can draw is a value that produces a blank card. A story
 * whose shape is none of these is a list — the commonest thing a screen is, and the safest
 * placeholder for anything unrecognised.
 */
export enum WidgetKind {
  /** A queue, an index, a feed — records one after another. */
  List = 'list',
  /** Records in columns, the shape a back office mostly takes. */
  Table = 'table',
  /** The actor SUBMITS something. */
  Form = 'form',
  /** A trend or a comparison over time. */
  Chart = 'chart',
  /** Headline figures — a summary, a tracker, a status board. */
  Stat = 'stat',
}

/**
 * The shapes a landing page's bento fragment can take.
 *
 * A closed set for the same reason as {@link WidgetKind}: each value is one stamped primitive, so a
 * value nothing can draw is a tile with an empty bottom.
 */
export const BENTO_FRAGMENT_KINDS: BentoFragmentKind[] = ['list', 'note', 'people', 'steps']

/**
 * The controls a landing-gate field can be — the simplest native inputs, and no picker of any
 * kind. A closed set for the same reason as {@link BENTO_FRAGMENT_KINDS}: each value is one plain
 * element the seed's gate knows how to draw.
 */
export const LANDING_GATE_FIELD_KINDS: LandingGateFieldKind[] = ['text', 'select', 'number', 'date']

/** The bands the guest header menu can jump to, in page order. */
export const LANDING_ANCHORS: LandingAnchor[] = [
  'how', 'features', 'use-cases', 'why', 'approach', 'community', 'about',
]

/** Entries of the guest header menu: fewer is not a menu, more crowds a phone's header. */
export const LANDING_MENU = { min: 2, max: 4 } as const

/** Every button or link of a landing page that can open a user story, in page order. */
export const LANDING_SLOTS: LandingSlot[] = [
  'hero.cta', 'hero.secondary', 'hero.browse',
  'useCase.1', 'useCase.2', 'useCase.3', 'useCase.4',
  'closing.primary', 'closing.secondary', 'closing.link.1', 'closing.link.2',
]
