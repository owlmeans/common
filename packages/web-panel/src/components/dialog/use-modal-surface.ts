import { useMemo, useReducer } from 'react'
import type { Toggleable } from '@owlmeans/client'

/**
 * The toggle `ModalHost` links to the modal service. Unlike `useToggle`, EVERY call re-renders the
 * host: the service signals each change of its stack with `open()`, also while already open (a
 * request stacked on another, or the upper one answered), and the host re-reads the stack then.
 */
export const useModalSurface = (): Toggleable => {
  const [, changed] = useReducer((count: number) => count + 1, 0)

  return useMemo<Toggleable>(() => {
    const handle: Toggleable = {
      opened: false,
      set: opened => {
        handle.opened = opened
        changed()
      },
      open: () => { handle.set(true) },
      close: () => { handle.set(false) },
      toggle: () => { handle.set(!handle.opened) },
    }

    return handle
  }, [])
}
