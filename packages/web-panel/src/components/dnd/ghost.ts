import { GHOST_STYLE } from './consts.local.js'
import type { DragGhost, DragPoint } from './types.local.js'

/**
 * A copy of the item under the pointer. It hangs on the document's body — a dialog that is centred by a transform would
 * hold it — so it takes along the text colour and font it stood in.
 */
export const makeDragGhost = (item: HTMLElement, grabbed: DragPoint): DragGhost => {
  const box = item.getBoundingClientRect()
  const { color, font } = getComputedStyle(item)
  const copy = item.cloneNode(true) as HTMLElement
  for (const element of [copy, ...copy.querySelectorAll('[id]')]) {
    element.removeAttribute('id')
  }
  copy.removeAttribute('data-drag-item')
  copy.setAttribute('aria-hidden', 'true')
  copy.setAttribute('data-drag-ghost', '')
  copy.inert = true
  Object.assign(copy.style, GHOST_STYLE, { width: `${box.width}px`, height: `${box.height}px`, color, font })

  const moveTo: DragGhost['moveTo'] = at => {
    copy.style.transform = `translate3d(${box.left + at.x - grabbed.x}px, ${box.top + at.y - grabbed.y}px, 0)`
  }

  moveTo(grabbed)
  document.body.append(copy)

  return { moveTo, remove: () => { copy.remove() } }
}
