import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'

/**
 * Holds a part of the page while the server works: out of reach of a pointer, the keyboard and a
 * screen reader (`inert`). The focus waits on the nearest focusable frame around it (`tabindex="-1"`:
 * the dialog's content, the lock's own box), and goes back to the control it was on afterwards —
 * unless the person has moved on by themselves.
 *
 * `inert` is set on the element rather than passed as a prop: React 18 drops a boolean `inert`. Call it
 * from a component that is mounted WITH the held element, or a hold that began before it is missed.
 */
export const useHeld = <Body extends HTMLElement>(held: boolean): RefObject<Body | null> => {
  const body = useRef<Body>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const element = body.current
    if (element == null) {
      return
    }
    const frame = element.parentElement?.closest<HTMLElement>('[tabindex="-1"]') ?? null
    if (held) {
      const active = document.activeElement
      const inside = active instanceof HTMLElement && element.contains(active)
      returnTo.current = inside ? active : null
      element.inert = true
      if (inside) {
        frame?.focus({ preventScroll: true })
      }

      return
    }
    element.inert = false
    const target = returnTo.current
    returnTo.current = null
    const active = document.activeElement
    if (target != null && target.isConnected && (active == null || active === document.body || active === frame)) {
      target.focus({ preventScroll: true })
    }
  }, [held])

  return body
}
