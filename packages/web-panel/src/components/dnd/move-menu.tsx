import { useLayoutEffect, useRef, useState } from 'react'
import type { FC, KeyboardEvent } from 'react'
import { GripVerticalIcon, Loader2Icon } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '../../@/components/ui/popover.js'
import { HANDLE, MENU, MENU_ITEM } from './consts.local.js'
import { useDragArea } from './context.js'
import { useDragTranslate } from './translate.js'
import type { DropChoice, MoveMenuProps } from './types.local.js'

const STEP: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => (at + 1) % count,
  ArrowUp: (at, count) => (at - 1 + count) % count,
  Home: () => 0,
  End: (_at, count) => count - 1,
}

const walk = (event: KeyboardEvent<HTMLElement>): void => {
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const step = STEP[event.key]
  if (step != null && items.length > 0) {
    event.preventDefault()
    items[step(items.indexOf(document.activeElement as HTMLElement), items.length)]?.focus()
  }
}

/** The item's Move button: pressed it lists the places the item can go to, held and moved it carries the item. */
export const MoveMenu: FC<MoveMenuProps> = ({ item, label, from, busy }) => {
  const { geometry, reorder, choose, follow } = useDragArea('DragItem')
  const text = useDragTranslate()
  const button = useRef<HTMLButtonElement>(null)
  const [choices, setChoices] = useState<DropChoice[] | null>(null)
  const name = text('move', label)

  // The item was moved from its menu and stands here now: the person goes on from the same button.
  useLayoutEffect(() => {
    if (follow.current === item) {
      follow.current = null
      button.current?.focus()
    }
  }, [follow, item])

  const show = (open: boolean): void => {
    setChoices(open && !busy ? geometry.choicesOf({ item, from }, reorder, { up: text('up'), down: text('down') }) : null)
  }

  return <Popover open={choices != null} onOpenChange={show} modal>
    <PopoverTrigger asChild>
      <button
        ref={button} type="button" data-drag-handle="" className={HANDLE} title={name}
        aria-label={name} aria-haspopup="menu" aria-disabled={busy ? true : undefined}
      >
        {busy
          ? <Loader2Icon aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          : <GripVerticalIcon aria-hidden="true" className="size-4" />}
      </button>
    </PopoverTrigger>
    <PopoverContent role="menu" aria-label={name} align="end" collisionPadding={12} className={MENU} onKeyDown={walk}>
      {choices?.length === 0 && <p className="m-0 px-2.5 py-1.5 text-sm">{text('nowhere')}</p>}
      {choices?.map(choice => <button
        key={`${choice.move.to}:${choice.move.index}`} type="button" role="menuitem" className={MENU_ITEM}
        onClick={() => {
          setChoices(null)
          choose(choice.move)
        }}
      >{choice.label}</button>)}
    </PopoverContent>
  </Popover>
}
