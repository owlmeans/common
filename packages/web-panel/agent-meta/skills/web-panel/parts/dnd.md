---
name: dnd
description: The ./dnd subpath — records a person moves between lists or within one (DragArea, DropList, DragItem). Every move is made by dragging or by plain presses through the item's Move button, both through one onMove. How it is laid out, run against a server and tested.
metadata:
  purposes: list
  mentions: DragArea, DropList, DragItem, DragMove, drag and drop, kanban, board, Move button, reorder, sortable, dragTo, @owlmeans/web-panel/dnd
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/web-panel — Drag and drop

## Subpath: `./dnd`

```ts
import { DragArea, DropList, DragItem } from '@owlmeans/web-panel/dnd'
import type { DragMove } from '@owlmeans/web-panel/dnd'
```

The package root does not re-export it. Tailwind must scan the package's `src` (see the core skill). It needs no
drag-and-drop package: never add one beside it.

| Job | Use |
|---|---|
| Cards moved between the columns of a board, the days of a plan, folders | `DragArea onMove` with one `DropList` per column and one `DragItem` per card |
| A list put in the person's own order | the same with `reorder` and one `DropList` |
| A column that does not take every card | `accepts={(item, from) => …}` on its `DropList` |
| Nothing may be moved (no right, a closed record) | `disabled` on the `DragArea`; one card alone: on its `DragItem` |
| A file dropped from the computer | not this: `ImageUploader`, or `@owlmeans/web-upload` |

## A board

```tsx
const move = useAction(async ({ item, to }: DragMove) => {
  await positions.save(await api.move.call({ params: { id: item }, body: { status: to } }))
}, { success: 'Position moved', failure: 'Could not move the position.' })

<DragArea onMove={next => move.run(next)} className="grid gap-4 md:grid-cols-3">
  {STATUSES.map(status => {
    const cards = positions.filter(position => position.status === status.id)

    return <DropList key={status.id} id={status.id} label={status.label}
      header={<h2 className="text-sm font-semibold">{status.label} ({cards.length})</h2>}
      empty={<p className="text-sm text-muted-foreground">No positions here.</p>}>
      {cards.map(position => <DragItem key={position.id} id={position.id} label={position.title}>
        <button type="button" onClick={() => dialog.open(position.id)}>{position.title}</button>
      </DragItem>)}
    </DropList>
  })}
</DragArea>
```

- **Two ways, one `onMove`.** A mouse carries the card from anywhere on it; a finger carries it by the Move button, so the
  page still scrolls from the card. The same button, pressed, opens a menu of the lists the card can go to: a click, a tap,
  Enter. Nobody has to be able to drag, so the app writes no second control (a status select, "Move to…") for it.
- **A press stays a press.** Whatever the card holds — a button that opens the record, a link, a field — works as anywhere
  else; a drag that began on it presses nothing.
- **The app owns where a card stands.** `onMove` gets `{ item, from, to, index }`; the card is drawn in its new list once the
  app's own state says so. Until the answered promise settles the card is marked as moving, and the moves of one area run
  one after another. An answer of `false` (a `useAction` that failed) leaves it where it was.
- `label` is required on both. The list's is its accessible name and its line in the Move menu; the card's names its Move
  button. `id` of a list is the value a move there stands for.
- `reorder`: a line shows the place between the cards, the menu offers Up and Down, and `index` — counted without the card
  itself — is what the server stores. Without it the order inside a list is the app's and `index` is the end.
- The area lays nothing out: `className` is its grid or its scrolled row (`flex gap-4 overflow-x-auto`, each `DropList`
  `w-72 shrink-0`). Leave the columns their full height (no `items-start`), so a card may be let go below a short one.
  Held near an edge, a column, the row or the page scrolls.
- The words of the button and the menu come in eight languages by themselves.

## In a test

```ts
const card = page.getByRole('listitem').filter({ hasText: 'Backend developer' })
await card.dragTo(page.getByRole('list', { name: 'Applied', exact: true }))            // by dragging
await page.getByRole('button', { name: 'Move Backend developer', exact: true }).click() // by presses
await page.getByRole('menuitem', { name: 'Applied', exact: true }).click()
await expect(page.getByRole('list', { name: 'Applied', exact: true }).getByText('Backend developer')).toBeVisible()
```

`dragTo` is a real drag here: no steps, waits or synthetic events. Prove the drag where a criterion says "drags", the menu
where it says "moves"; what counts is the list the card stands in, and after a reload still does.

## WRONG

```tsx
<li draggable onDragStart={…}>                              // the browser's own drag: no touch, no keyboard, no press
import { DndContext } from '@dnd-kit/core'                   // a package for what is here
<DropList id="applied" label="">                            // a column nobody can name
<DragItem …><select>{STATUSES…}</select></DragItem>         // a second way to move what the Move button moves
onMove={({ item, to }) => { void api.move.call(…) }}        // not answered, not told how it ended: return a useAction's run
```
