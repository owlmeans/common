import { useCallback, useMemo, useRef, useState } from 'react'
import type { FC } from 'react'
import { DragAreaContext } from './context.js'
import { makeDragGeometry } from './geometry.js'
import type { DragAreaProps, DragMove } from './types.js'
import type { DragAreaState, DropListEntries } from './types.local.js'
import { useDragMoves } from './use-moves.js'
import { useDragSession } from './use-session.js'

/**
 * Lists whose items a person moves — the columns of a board, the days of a plan, a list put in order. It lays nothing out:
 * `className` is the grid or the row its `DropList`s stand in.
 *
 *     const move = useAction(({ item, to }: DragMove) => orders.move(item, to), { success: 'Order moved', failure: 'Could not move the order.' })
 *
 *     <DragArea onMove={next => move.run(next)} className="grid gap-4 md:grid-cols-3">
 *       {STATUSES.map(status => <DropList key={status.id} id={status.id} label={status.label} header={<h2>{status.label}</h2>}>
 *         {orders.of(status.id).map(order => <DragItem key={order.id} id={order.id} label={order.title}>
 *           <button type="button" onClick={() => dialog.open(order.id)}>{order.title}</button>
 *         </DragItem>)}
 *       </DropList>)}
 *     </DragArea>
 *
 * The app owns where every item stands: an item is drawn in its new list once `onMove` has changed that.
 */
export const DragArea: FC<DragAreaProps> = ({ onMove, reorder = false, disabled = false, className, children }) => {
  const root = useRef<HTMLDivElement>(null)
  const follow = useRef<string | null>(null)
  const [lists] = useState<DropListEntries>(() => new Map())
  const [geometry] = useState(() => makeDragGeometry(root, lists))
  const { moving, carry } = useDragMoves(onMove, follow)
  const { active, press } = useDragSession({ geometry, reorder, onDrop: carry })

  const choose = useCallback((move: DragMove) => {
    // Within its list the button stays where the focus is; in another list it appears anew.
    follow.current = move.to !== move.from ? move.item : null
    carry(move)
  }, [carry])

  const state = useMemo<DragAreaState>(
    () => ({ active, press, geometry, reorder, disabled, moving, lists, choose, follow }),
    [active, press, geometry, reorder, disabled, moving, lists, choose],
  )

  return <DragAreaContext.Provider value={state}>
    <div ref={root} data-drag-area="" className={className}>{children}</div>
  </DragAreaContext.Provider>
}
