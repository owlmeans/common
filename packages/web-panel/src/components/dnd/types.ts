import type { ReactNode } from 'react'

/** One move a person made, by dragging or from the item's Move menu. */
export interface DragMove {
  /** The `id` of the moved `DragItem`. */
  item: string
  /** The `id` of the `DropList` it stood in. */
  from: string
  /** The `id` of the `DropList` it goes to; the same as `from` only with `reorder`. */
  to: string
  /** Its place in that list, from 0, counted without the item itself; the end of the list where nobody chose a place. */
  index: number
}

export interface DragAreaProps {
  /**
   * Carries the move out: the app's own state and the server. An answered promise keeps the item marked as
   * moving until it settles; the moves of one area run one after another, so `move => save.run(move)` of a
   * `useAction` never meets a run of its own.
   */
  onMove: (move: DragMove) => unknown
  /** The order inside a list is the person's too: a line shows the place, the Move menu offers up and down. */
  reorder?: boolean
  /** Nothing moves: no Move buttons, no dragging. The items stay readable and pressable. */
  disabled?: boolean
  className?: string
  children: ReactNode
}

export interface DropListProps {
  /** The value a move to this list stands for: a status, a day, a folder. */
  id: string
  /** The list's name: read out, shown in the Move menu, and what a test finds it by. */
  label: string
  /** Whether this list takes the item; one it does not take is neither marked nor offered. Default: every item. */
  accepts?: (item: string, from: string) => boolean
  /** Shown above the items — a heading, a count. The items may be dropped on it as well. */
  header?: ReactNode
  /** Shown while the list has no item. */
  empty?: ReactNode
  className?: string
  /** Classes of the `<ul>` that holds the items. */
  listClassName?: string
  /** `DragItem`s. */
  children?: ReactNode
}

export interface DragItemProps {
  /** The record's own id. */
  id: string
  /** What a person calls the record: names its Move button ("Move Fern"). */
  label: string
  /** This one item stays where it is; everything else about it works. */
  disabled?: boolean
  className?: string
  /** The card. A press on what is inside stays a press: a link opens, a button acts, a field is typed into. */
  children: ReactNode
}
