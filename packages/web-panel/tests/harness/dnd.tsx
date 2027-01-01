import { useCallback, useState } from 'react'
import type { FC } from 'react'
import { DragArea, DragItem, DropList } from '../../src/dnd/index.js'
import type { DragMove } from '../../src/dnd/index.js'
import { Dialog, DialogContent, DialogTitle } from '../../src/dialog/index.js'

/**
 * The drag-and-drop scenarios: a board of positions whose moves a server answers.
 *
 * - `?reorder=1` — the order inside a list is the person's too.
 * - `?wait=1` — a move waits for `window.__dnd.answer(true | false)`; else it is made at once.
 * - `?dialog=1` — the board stands in a dialog.  `?off=1` — nothing moves.  `?row=1` — items side by side.
 * - `?tall=1` — a page longer than the window.  `?control=1` — a title is a control, 44px high under a finger.
 */
interface Position { id: string, title: string, list: string }

const query = new URLSearchParams(window.location.search)
const on = (name: string): boolean => query.get(name) === '1'
const LISTS = [{ id: 'saved', label: 'Saved' }, { id: 'applied', label: 'Applied' }, { id: 'offer', label: 'Offer' }]
const LONG = 'Principal engineer for the reading-room catalogue and every one of its branch libraries'

const TITLE = 'cursor-pointer text-left text-sm font-medium'
const CONTROL = `${TITLE} inline-flex min-w-0 items-center max-md:min-h-11 pointer-coarse:min-h-11`

const START: Position[] = [
  { id: 'p1', title: 'Backend developer', list: 'saved' },
  { id: 'p2', title: 'Data analyst', list: 'saved' },
  { id: 'p3', title: LONG, list: 'saved' },
  { id: 'p4', title: 'Tester', list: 'applied' },
]

const Board: FC = () => {
  const [positions, setPositions] = useState(START)
  const [log, setLog] = useState<string[]>([])
  const say = (line: string): void => { setLog(lines => [...lines, line]) }

  const move = useCallback(async ({ item, from, to, index }: DragMove) => {
    say(`${item} ${from}>${to} @${index}`)
    if (on('wait')) {
      const answer = await new Promise<boolean>(resolve => { (window as unknown as { __dnd: object }).__dnd = { answer: resolve } })
      if (!answer) return false
    }
    setPositions(all => {
      const moved = { ...all.find(position => position.id === item)!, list: to }
      const others = all.filter(position => position.id !== item)
      const target = others.filter(position => position.list === to)
      const before = target[index]
      const at = before != null ? others.indexOf(before) : others.length

      return [...others.slice(0, at), moved, ...others.slice(at)]
    })

    return true
  }, [])

  return <>
    <DragArea onMove={move} reorder={on('reorder')} disabled={on('off')} className="grid gap-4 md:grid-cols-3">
      {LISTS.map(list => {
        const items = positions.filter(position => position.list === list.id)

        return <DropList
          key={list.id} id={list.id} label={list.label} accepts={(_item, from) => list.id !== 'offer' || from === 'applied'}
          header={<h2 className="m-0 flex justify-between text-sm font-semibold"><span>{list.label}</span><span>{items.length}</span></h2>}
          empty={<p className="m-0 text-sm text-muted-foreground">Nothing here yet.</p>}
          listClassName={on('row') ? 'flex-row flex-wrap [&>li]:w-28' : undefined}
        >
          {items.map(position => <DragItem key={position.id} id={position.id} label={position.title}>
            <button type="button" className={on('control') ? CONTROL : TITLE} onClick={() => { say(`open ${position.id}`) }}>
              {position.title}
            </button>
            {position.id === 'p2' && <input aria-label="Note" className="mt-2 w-full rounded border px-2 py-1 text-sm" />}
          </DragItem>)}
        </DropList>
      })}
    </DragArea>
    <pre id="dnd-log" className="mt-6 text-xs">{log.join('\n')}</pre>
  </>
}

export const DndScreen: FC = () => <div id="dnd-page" className="bg-background p-4 text-foreground">
  {on('dialog')
    ? <Dialog open><DialogContent size="xl"><DialogTitle>Board</DialogTitle><Board /></DialogContent></Dialog>
    : <Board />}
  {on('tall') && <div style={{ height: 1600 }} />}
</div>
