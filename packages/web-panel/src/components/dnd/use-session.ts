import { useCallback, useEffect, useRef, useState } from 'react'
import { CLAIMING, DRAG_EXEMPT, DRAG_HANDLE, DRAG_ITEM, DRAG_THRESHOLD_PX } from './consts.local.js'
import { makeDragGhost } from './ghost.js'
import { makeDragScroll } from './scroll.js'
import type { ActiveDrag, DragGhost, DragSession, DragSessionOptions, DropPlace } from './types.local.js'

/** The click a browser sends after the pointer that carried an item is let go: no press of the person's. */
const swallowClick = (): void => {
  const swallow = (event: Event): void => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', swallow, { capture: true, once: true })
  setTimeout(() => { window.removeEventListener('click', swallow, true) })
}

/** The same for a carry given up while the button is still held: its release is no press either, the next press is one. */
const swallowRelease = (): void => {
  const settle = (event: Event): void => {
    window.removeEventListener('pointerup', settle, true)
    window.removeEventListener('pointerdown', settle, true)
    if (event.type === 'pointerup') {
      swallowClick()
    }
  }
  window.addEventListener('pointerup', settle, true)
  window.addEventListener('pointerdown', settle, true)
}

const samePlace = (one: DropPlace | null, other: DropPlace | null): boolean => one === other
  || (one != null && other != null && one.list === other.list && one.before === other.before && one.after === other.after)

/**
 * One drag at a time, out of pointer events: a mouse or a pen takes the item anywhere, a finger by its Move button alone, so
 * the page still scrolls under it. Where it lands is read at the pointer itself, on the release as well: a drag of a single
 * jump counts like a slow one. Escape, a lost pointer or a window left behind put the item back.
 */
export const useDragSession = (options: DragSessionOptions): DragSession => {
  const [active, setActive] = useState<ActiveDrag | null>(null)
  const latest = useRef(options)
  latest.current = options
  const cancel = useRef<(() => void) | null>(null)

  useEffect(() => () => { cancel.current?.() }, [])

  const press = useCallback<DragSession['press']>((event, item, from) => {
    const node = event.currentTarget
    const target = event.target as Element
    // An event of the Move menu bubbles here through its portal; one of an item inside this item is that item's.
    const mine = node.contains(target) && target.closest(DRAG_ITEM) === node && target.closest(DRAG_EXEMPT) == null
    const byHand = event.pointerType !== 'touch' || target.closest(DRAG_HANDLE) != null
    if (cancel.current != null || event.button !== 0 || !event.isPrimary || !mine || !byHand) {
      return
    }
    const { pointerId } = event
    const start = { x: event.clientX, y: event.clientY }
    const at = { ...start }
    let ghost: DragGhost | null = null
    let place: DropPlace | null = null

    const locate = (): void => {
      const { geometry, reorder } = latest.current
      const next = geometry.placeAt(at, { item, from }, reorder)
      if (!samePlace(next, place)) {
        place = next
        setActive({ item, from, place })
      }
    }
    const scroll = makeDragScroll(at, locate)

    const follow = (moved: PointerEvent): void => {
      at.x = moved.clientX
      at.y = moved.clientY
      if (ghost == null) {
        if (Math.hypot(at.x - start.x, at.y - start.y) < DRAG_THRESHOLD_PX) {
          return
        }
        ghost = makeDragGhost(node, start)
        setActive({ item, from, place })
        scroll.start()
      }
      ghost.moveTo(at)
      locate()
    }

    const finish = (dropped: boolean): void => {
      for (const [name, listener] of Object.entries(listeners)) {
        window.removeEventListener(name, listener as EventListener, CLAIMING)
      }
      cancel.current = null
      scroll.stop()
      if (ghost == null) {
        return
      }
      ghost.remove()
      setActive(null)
      const move = dropped && place != null ? latest.current.geometry.moveOf({ item, from }, place) : null
      if (move != null) {
        latest.current.onDrop(move)
      }
    }

    const listeners = {
      pointermove: (moved: PointerEvent) => {
        if (moved.pointerId !== pointerId) {
          return
        }
        // The button was let go where the page could not see it.
        if (moved.buttons === 0) {
          finish(false)
        } else {
          follow(moved)
        }
      },
      pointerup: (released: PointerEvent) => {
        if (released.pointerId !== pointerId) {
          return
        }
        follow(released)
        if (ghost != null) {
          swallowClick()
        }
        finish(true)
      },
      // The finger carries: unclaimed, its release counts as a flick, and the browser swallows the tap after it.
      touchmove: (moved: TouchEvent) => {
        if (moved.cancelable) {
          moved.preventDefault()
        }
      },
      pointercancel: (lost: PointerEvent) => {
        if (lost.pointerId === pointerId) {
          finish(false)
        }
      },
      keydown: (key: KeyboardEvent) => {
        if (key.key === 'Escape' && ghost != null) {
          key.preventDefault()
          key.stopImmediatePropagation()
          swallowRelease()
          finish(false)
        }
      },
      blur: (left: Event) => {
        if (left.target === window) {
          finish(false)
        }
      },
    }
    for (const [name, listener] of Object.entries(listeners)) {
      window.addEventListener(name, listener as EventListener, CLAIMING)
    }
    cancel.current = () => { finish(false) }
  }, [])

  return { active, press }
}
