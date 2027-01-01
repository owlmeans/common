import { useContext } from 'react'
import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import { ITEM_BODY, ITEM_BOX, PLACE_LINE } from './consts.local.js'
import { DropListContext, useDragArea } from './context.js'
import { MoveMenu } from './move-menu.js'
import type { DragItemProps } from './types.js'

/**
 * One record of a list: carried with the mouse from anywhere on it, with a finger by its Move button, and moved without any
 * dragging from the menu that button opens. What is inside keeps its own presses.
 */
export const DragItem: FC<DragItemProps> = ({ id, label, disabled = false, className, children }) => {
  const area = useDragArea('DragItem')
  const list = useContext(DropListContext)
  if (list == null) {
    throw new SyntaxError('DragItem stands outside a DropList')
  }
  const { active, moving } = area
  const still = disabled || area.disabled
  const busy = moving.has(id)
  const place = active?.place?.list === list ? active.place : null
  const line = place?.before === id ? 'before' : place?.after === id ? 'after' : null

  return <li
    data-drag-item={id} data-movable={still || busy ? undefined : ''} data-moving={busy ? '' : undefined}
    data-dragging={active?.item === id ? '' : undefined} aria-busy={busy ? true : undefined}
    onPointerDown={still || busy ? undefined : event => { area.press(event, id, list) }}
    onDragStart={still ? undefined : event => { event.preventDefault() }}
    className={cn(ITEM_BOX, className)}
  >
    {line != null && <span aria-hidden="true" data-drop-line={line} className={cn(PLACE_LINE, place?.beside === true
      ? cn('inset-x-auto inset-y-0 h-auto w-0.5', line === 'before' ? '-left-[5px]' : '-right-[5px]')
      : line === 'before' ? '-top-[5px]' : '-bottom-[5px]')} />}
    <div className={ITEM_BODY}>{children}</div>
    {!still && <MoveMenu item={id} label={label} from={list} busy={busy} />}
  </li>
}
