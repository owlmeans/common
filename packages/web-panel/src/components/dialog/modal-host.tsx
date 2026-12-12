import { useCallback, useEffect, useRef, useState } from 'react'
import type { FC } from 'react'
import { useContext, useNavigate } from '@owlmeans/client'
import type { ModalStackLayer } from '@owlmeans/client'
import { Dialog } from '../../@/components/ui/dialog.js'
import { MODAL_UNMOUNT_DELAY } from './consts.local.js'
import type { ShownModalLayer } from './types.local.js'
import { useModalSurface } from './use-modal-surface.js'

/** `shown` brought up to the live stack — the same array when nothing changed. */
const follow = (
  shown: ShownModalLayer[], stack: readonly ModalStackLayer[], nextKey: () => number
): ShownModalLayer[] => {
  let changed = false
  const next = shown.map(item => {
    const open = stack.includes(item.layer)
    if (open === item.open) {
      return item
    }
    changed = true

    return { ...item, open }
  })
  for (const layer of stack) {
    if (!shown.some(item => item.layer === layer)) {
      changed = true
      next.push({ layer, key: nextKey(), open: true })
    }
  }

  return changed ? next : shown
}

/**
 * Renders `@owlmeans/client`'s modal stack — `ctx.modal().request(Body)` opens `Body` here and
 * resolves with what it hands to `modal.response(value)` (`null` for `modal.cancel()`, Escape or
 * an outside click).
 *
 * Mount it ONCE, in the application's root layout (inside the router: a body gets
 * `modal.navigator`). The body renders its own `DialogContent`. A request made while another is
 * open opens over it; the lower one stays mounted underneath and is back in front, its state
 * intact, once the upper one is answered.
 */
export const ModalHost: FC = () => {
  const context = useContext()
  const navigator = useNavigate()
  const toggle = useModalSurface()
  // Every layer on the stack, plus the answered ones still animating closed.
  const [shown, setShown] = useState<ShownModalLayer[]>([])
  const keys = useRef(0)

  useEffect(() => {
    let live = true
    void context.waitForInitialized().then(() => {
      if (live) {
        const modal = context.modal()
        modal.navigator = navigator
        modal.link(toggle)
      }
    })

    return () => { live = false }
  }, [context, navigator, toggle])

  // The surface re-renders on every signal of the service; the stack is read then.
  const next = follow(shown, toggle.opened ? context.modal().stack : [], () => ++keys.current)
  if (next !== shown) {
    setShown(next)
  }

  // Once the close animation is over an answered body goes, so nothing of it outlives its dialog.
  useEffect(() => {
    if (shown.every(item => item.open)) {
      return
    }
    const timer = setTimeout(() => { setShown(current => current.filter(item => item.open)) }, MODAL_UNMOUNT_DELAY)

    return () => { clearTimeout(timer) }
  }, [shown])

  // A dismissal is an answer too: without it the request's promise would never settle. Only the
  // top dialog can be dismissed, and only the layer it shows is answered.
  const dismiss = useCallback((layer: ModalStackLayer) => {
    const modal = context.modal()
    if (modal.layer() === layer) {
      modal.cancel()
    }
  }, [context])

  return <>
    {next.map(({ layer, key, open }) => {
      const Body = layer.Com

      return <Dialog key={key} open={open} onOpenChange={opened => { if (!opened) dismiss(layer) }}>
        <Body modal={context.modal()} />
      </Dialog>
    })}
  </>
}
