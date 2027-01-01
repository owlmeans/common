import { SCROLL_EDGE_PX, SCROLL_STEP_PX } from './consts.local.js'
import type { DragPoint, DragScroll } from './types.local.js'

/** How far to scroll for a pointer this far into a box: faster the nearer an edge, nothing in the middle. */
const stepOf = (at: number, start: number, end: number): number => {
  const edge = Math.min(SCROLL_EDGE_PX, (end - start) / 4)
  const near = at < start + edge ? at - start - edge : at > end - edge ? at - end + edge : 0

  return Math.round(Math.max(-1, Math.min(1, near / edge)) * SCROLL_STEP_PX)
}

/** Whatever scrolls around the pointer — a column, a board, the page — moves while the pointer is held near its edge. */
export const makeDragScroll = (at: DragPoint, scrolled: () => void): DragScroll => {
  let frame = 0

  const boxesAt = (): Element[] => {
    const boxes: Element[] = []
    for (let box = document.elementFromPoint(at.x, at.y); box != null && box !== document.body; box = box.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(box)
      if (box !== document.documentElement && /auto|scroll/.test(`${overflowX} ${overflowY}`)) {
        boxes.push(box)
      }
    }

    return document.scrollingElement != null ? [...boxes, document.scrollingElement] : boxes
  }

  const scroll = (): void => {
    let moved = false
    for (const box of boxesAt()) {
      const page = box === document.scrollingElement
      const { left, right, top, bottom } = page
        ? { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight }
        : box.getBoundingClientRect()
      const { scrollLeft, scrollTop } = box
      box.scrollBy({ left: stepOf(at.x, left, right), top: stepOf(at.y, top, bottom), behavior: 'instant' })
      moved ||= box.scrollLeft !== scrollLeft || box.scrollTop !== scrollTop
    }
    if (moved) {
      scrolled()
    }
    frame = requestAnimationFrame(scroll)
  }

  return {
    start: () => { frame = requestAnimationFrame(scroll) },
    stop: () => { cancelAnimationFrame(frame) },
  }
}
