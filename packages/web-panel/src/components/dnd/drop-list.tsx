import { Children, useLayoutEffect } from 'react'
import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import { LIST_BODY, LIST_BOX, LIST_EMPTY, LIST_ITEMS } from './consts.local.js'
import { DropListContext, useDragArea } from './context.js'
import type { DropListProps } from './types.js'

/**
 * One list items are moved to and from. The whole box takes a drop, its header included; the items stand in a `<ul>` named by
 * `label`, so a reader and a test find the list the way a person names it.
 */
export const DropList: FC<DropListProps> = ({ id, label, accepts, header, empty, className, listClassName, children }) => {
  const { active, lists } = useDragArea('DropList')

  useLayoutEffect(() => { lists.set(id, { label, accepts }) })
  useLayoutEffect(() => () => { lists.delete(id) }, [lists, id])

  const over = active?.place?.list === id
  const refused = active != null && active.from !== id && accepts?.(active.item, active.from) === false

  return <DropListContext.Provider value={id}>
    <div
      data-drop-list={id} data-drop-over={over ? '' : undefined} data-drop-refused={refused ? '' : undefined}
      className={cn(LIST_BOX, className)}
    >
      {header}
      <div className={LIST_BODY}>
        {/* `list-none` takes the role away in WebKit: it is said again. */}
        <ul role="list" aria-label={label} className={cn(LIST_ITEMS, listClassName)}>{children}</ul>
        {empty != null && Children.toArray(children).length === 0 && <div className={LIST_EMPTY}>{empty}</div>}
      </div>
    </div>
  </DropListContext.Provider>
}
