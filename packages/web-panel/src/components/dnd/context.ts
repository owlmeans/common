import { createContext, useContext } from 'react'
import type { DragAreaState } from './types.local.js'

export const DragAreaContext = createContext<DragAreaState | null>(null)

/** The `id` of the list an item stands in. */
export const DropListContext = createContext<string | null>(null)

export const useDragArea = (part: string): DragAreaState => {
  const area = useContext(DragAreaContext)
  if (area == null) {
    throw new SyntaxError(`${part} stands outside a DragArea`)
  }

  return area
}
