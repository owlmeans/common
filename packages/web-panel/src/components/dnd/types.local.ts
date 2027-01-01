import type { PointerEvent, RefObject } from 'react'
import type { DragMove, DropListProps } from './types.js'

/** A string the parts show themselves; the lib-tier `dnd` bundle carries each in eight languages. */
export type DragTextKey = 'move' | 'up' | 'down' | 'nowhere'

/** The bundle in the current language, English for a missing key; `item` fills `{{item}}`. */
export interface DragTranslate {
  (key: DragTextKey, item?: string): string
}

/** A point of the window. */
export interface DragPoint { x: number, y: number }

/** Where a carried item would land. */
export interface DropPlace {
  list: string
  /** The item it goes before; `null`: the end of the list, or a list whose order is not the person's. */
  before: string | null
  /** At the end: the item it goes after; `null` in an empty list. */
  after: string | null
  /** The items stand side by side there, so the line between them is upright. */
  beside: boolean
}

/** The item under way, and where it would land now. */
export interface ActiveDrag extends Moved { place: DropPlace | null }

/** A place of the Move menu. */
export interface DropChoice { move: DragMove, label: string }

/** What the lists of an area tell it, by their id. */
export type DropListEntries = Map<string, Pick<DropListProps, 'label' | 'accepts'>>

/** What moves, and the list it stands in. */
export type Moved = Pick<DragMove, 'item' | 'from'>

/** What one area looks up on the page: the lists and items of its own, never those of an area inside it. */
export interface DragGeometry {
  /** The place under a point, `null` where the item cannot be let go. */
  placeAt: (at: DragPoint, moved: Moved, reorder: boolean) => DropPlace | null
  /** The move a place means, `null` when it changes nothing. */
  moveOf: (moved: Moved, place: DropPlace) => DragMove | null
  /** Every place the item can go to without dragging, in the order of the page. */
  choicesOf: (moved: Moved, reorder: boolean, words: { up: string, down: string }) => DropChoice[]
}

/** The picture of the item that follows the pointer. */
export interface DragGhost {
  moveTo: (at: DragPoint) => void
  remove: () => void
}

export interface DragSessionOptions {
  geometry: DragGeometry
  reorder: boolean
  onDrop: (move: DragMove) => void
}

export interface DragSession {
  active: ActiveDrag | null
  /** A pointer went down on an item: a drag begins once it has travelled, a press stays a press. */
  press: (event: PointerEvent<HTMLElement>, item: string, from: string) => void
}

/** The page scrolling under a drag that is held near an edge. */
export interface DragScroll {
  start: () => void
  stop: () => void
}

/** The moves of one area, carried out one after another. */
export interface DragMoves {
  /** The items whose move is being carried out. */
  moving: ReadonlySet<string>
  carry: (move: DragMove) => void
}

/** What an area gives its lists and items. */
export interface DragAreaState extends DragSession {
  geometry: DragGeometry
  reorder: boolean
  disabled: boolean
  moving: DragMoves['moving']
  lists: DropListEntries
  /** Carry out a move of the Move menu; the focus follows the item to its new place. */
  choose: (move: DragMove) => void
  /** The item whose Move button takes the focus when it appears in its new place. */
  follow: RefObject<string | null>
}

export interface MoveMenuProps {
  item: string
  /** What a person calls the item. */
  label: string
  /** The list it stands in. */
  from: string
  /** Its last move is still being carried out: the button turns and opens nothing. */
  busy: boolean
}
