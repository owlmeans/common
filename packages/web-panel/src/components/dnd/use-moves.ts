import { useCallback, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { logger } from '@owlmeans/log'
import type { DragMove } from './types.js'
import type { DragMoves } from './types.local.js'

const log = logger('web-panel:dnd')

/** The app's `onMove`, one move after another, and the items whose move it still works on. */
export const useDragMoves = (onMove: (move: DragMove) => unknown, follow: RefObject<string | null>): DragMoves => {
  const [moving, setMoving] = useState<DragMoves['moving']>(() => new Set())
  const latest = useRef(onMove)
  latest.current = onMove
  const last = useRef<Promise<unknown> | null>(null)

  const carry = useCallback((move: DragMove): void => {
    const run = async (): Promise<unknown> => {
      try {
        return await latest.current(move)
      } catch (cause) {
        log.error('A move failed', cause)

        return false
      }
    }
    // With nothing under way the move is made within the event itself, so an app that shows it at once does.
    const task = last.current == null ? run() : last.current.then(run)
    last.current = task
    setMoving(items => new Set([...items, move.item]))
    void task.then(answer => {
      if (last.current === task) {
        last.current = null
      }
      if (answer === false && follow.current === move.item) {
        follow.current = null
      }
      setMoving(items => new Set([...items].filter(item => item !== move.item)))
    })
  }, [follow])

  return { moving, carry }
}
