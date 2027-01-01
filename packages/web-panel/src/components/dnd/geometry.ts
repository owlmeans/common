import type { RefObject } from 'react'
import { DRAG_AREA, DRAG_ITEM, DROP_LIST } from './consts.local.js'
import type { DragGeometry, DragPoint, DropListEntries, DropPlace, Moved } from './types.local.js'

const idOf = (item: HTMLElement): string => item.dataset.dragItem ?? ''

/** Whether two boxes stand on one line: the smaller one is mostly beside the other. */
const sideBySide = (one: DOMRect | undefined, other: DOMRect | undefined): boolean => one != null && other != null
  && Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > Math.min(one.height, other.height) / 2

/** Everything is read off the page at the moment it is asked: lists scroll, items come and go under a drag. */
export const makeDragGeometry = (root: RefObject<HTMLElement | null>, lists: DropListEntries): DragGeometry => {
  const own = (list: Element): boolean => list.closest(DRAG_AREA) === root.current

  const itemsOf = (list: Element): HTMLElement[] =>
    Array.from(list.querySelectorAll<HTMLElement>(DRAG_ITEM)).filter(item => item.closest(DROP_LIST) === list)

  const listOf = (id: string): HTMLElement | undefined =>
    Array.from(root.current?.querySelectorAll<HTMLElement>(DROP_LIST) ?? []).find(list => own(list) && list.dataset.dropList === id)

  const takes = (list: string, { item, from }: Moved): boolean => lists.get(list)?.accepts?.(item, from) !== false

  /** Where in a list the point falls, between the items that stay. */
  const placeIn = (list: HTMLElement, id: string, at: DragPoint, item: string): DropPlace => {
    const others = itemsOf(list).filter(other => idOf(other) !== item)
    const boxes = others.map(other => other.getBoundingClientRect())
    const beside = (index: number): boolean => sideBySide(boxes[index], boxes[index - 1]) || sideBySide(boxes[index], boxes[index + 1])
    const next = boxes.findIndex((box, index) => at.y < box.top || (beside(index)
      ? at.y <= box.bottom && at.x < box.left + box.width / 2
      : at.y < box.top + box.height / 2))
    const last = others.length - 1

    return next < 0
      ? { list: id, before: null, after: last < 0 ? null : idOf(others[last]!), beside: beside(last) }
      : { list: id, before: idOf(others[next]!), after: null, beside: beside(next) }
  }

  const placeAt: DragGeometry['placeAt'] = (at, moved, reorder) => {
    let list = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>(DROP_LIST) ?? null
    while (list != null && !own(list)) {
      list = list.parentElement?.closest<HTMLElement>(DROP_LIST) ?? null
    }
    const id = list?.dataset.dropList
    if (list == null || id == null || (id === moved.from ? !reorder : !takes(id, moved))) {
      return null
    }

    return reorder ? placeIn(list, id, at, moved.item) : { list: id, before: null, after: null, beside: false }
  }

  const moveOf: DragGeometry['moveOf'] = ({ item, from }, { list, before }) => {
    const element = listOf(list)
    if (element == null) {
      return null
    }
    const all = itemsOf(element).map(idOf)
    const others = all.filter(id => id !== item)
    const index = before == null ? others.length : Math.max(others.indexOf(before), 0)

    return list === from && index === all.indexOf(item) ? null : { item, from, to: list, index }
  }

  const choicesOf: DragGeometry['choicesOf'] = (moved, reorder, words) => {
    const { item, from } = moved
    const home = listOf(from)
    const order = home != null ? itemsOf(home).map(idOf) : []
    const at = order.indexOf(item)
    const shift = (label: string, index: number) => reorder && at >= 0 && index >= 0 && index < order.length
      ? [{ label, move: { item, from, to: from, index } }]
      : []
    const others = Array.from(root.current?.querySelectorAll<HTMLElement>(DROP_LIST) ?? [])
      .filter(list => own(list) && list.dataset.dropList !== from && takes(list.dataset.dropList ?? '', moved))
      .map(list => {
        const to = list.dataset.dropList ?? ''

        return { label: lists.get(to)?.label ?? to, move: { item, from, to, index: itemsOf(list).length } }
      })

    return [...shift(words.up, at - 1), ...shift(words.down, at + 1), ...others]
  }

  return { placeAt, moveOf, choicesOf }
}
