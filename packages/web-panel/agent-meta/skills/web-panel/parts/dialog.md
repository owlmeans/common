---
name: dialog
description: The ./dialog subpath — the standard dialogs every OwlMeans web app shares — a record taken from a list (RecordDialog, useRecordDialog), the confirmation in front of an action (ConfirmDialog), the tuned shadcn Dialog/AlertDialog primitives, ModalHost for ctx.modal() requests, sizes, strings and DOM hooks.
metadata:
  purposes: dialog, detail, form, list
  mentions: RecordDialog, useRecordDialog, ConfirmDialog, ModalHost, DialogContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription, AlertDialog, @owlmeans/web-panel/dialog
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/web-panel — Dialogs

## Subpath: `./dialog`

```ts
import {
  RecordDialog, useRecordDialog, ConfirmDialog, ModalHost,
  Dialog, DialogTrigger, DialogContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription, DialogClose,
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogFooter, AlertDialogTitle, AlertDialogDescription,
  AlertDialogAction, AlertDialogCancel,
} from '@owlmeans/web-panel/dialog'
import type { DialogSize, RecordDialogProps, ConfirmDialogProps } from '@owlmeans/web-panel/dialog'
```

The package root does not re-export it. This subpath IS the app's dialog: an app's code imports
these (same shadcn names, same `data-slot`s) and never vendors a shadcn dialog of its own. Where a
package resolves primitives through the app's `@` alias, `components/ui/dialog.tsx` and
`alert-dialog.tsx` stay as one-line re-exports of this subpath — never a copy.

| Part | When |
|---|---|
| `RecordDialog` + `useRecordDialog` | A record taken from a list: its detail (view), its form (edit), the empty form (create) |
| `ConfirmDialog` | "Are you sure?" before an action — alone, or stacked over a record dialog |
| `Dialog` + `DialogContent` + `DialogHeader` / `DialogBody` / `DialogFooter` / `DialogTitle` / `DialogDescription` | Any other dialog: a small form, a chooser, a notice |
| `AlertDialog*` | A blocking question of the app's own shape (`ConfirmDialog` covers the usual one) |
| `ModalHost` | Renders `ctx.modal().request(Body)` — mount once in the root layout |

## The list → record pattern (copy this shape)

The SCREEN that shows the list owns the record dialog. One hook, one `RecordDialog`, one
`ConfirmDialog`:

```tsx
import { useState, type FC } from 'react'
import { Button } from '@/components/ui/button'
import { useAction } from '@owlmeans/web-panel/controls'
import { ConfirmDialog, RecordDialog, useRecordDialog } from '@owlmeans/web-panel/dialog'

export const ShelvesScreen: FC = () => {
  const { shelves, refresh } = useShelves()                 // the app's collection and its reload
  const shelf = useRecordDialog<string>()                   // 1. the screen owns it
  const [deleting, setDeleting] = useState(false)
  const current = shelves.find(item => item.id === shelf.state.id)

  const save = useAction(async (values: ShelfValues) => {
    const saved = await saveShelf(shelf.state.id, values)     // create when there is no id
    await refresh()                                           // 4. refresh the collection…
    shelf.open(saved.id)                                      //    …and go back to view mode
  }, { success: 'Shelf saved', failure: 'Could not save the shelf.', toastFailure: false })

  return <>
    <ShelfTable
      rows={shelves}
      onRowClick={row => shelf.open(row.id)}                  // 2. a row opens the record
      onNew={shelf.create}                                    //    "New" opens the empty form
    />

    <RecordDialog
      {...shelf.props}                                        // 3. open, onOpenChange, mode
      title={shelf.state.mode === 'create' ? 'New shelf' : current?.name}
      busy={save.pending} busyLabel="Saving…"                 // 8. held, with a word of what goes on
      progress={save.progress} error={save.error}             //    a failure stands above the footer
      footer={shelf.state.mode === 'view'
        ? <>
          <Button variant="outline" onClick={() => setDeleting(true)}>Delete</Button>
          <Button onClick={shelf.edit}>Edit</Button>
        </>
        : <>
          <Button variant="outline" onClick={shelf.state.mode === 'create' ? shelf.close : shelf.view}>Cancel</Button>
          <Button type="submit" form="shelf-form">Save</Button>
        </>}
    >
      {shelf.state.mode === 'view'
        ? current != null && <>
          <ShelfDetail shelf={current} />
          <BooksSection shelfId={current.id} />               {/* 7. owned children: a section, in place */}
        </>
        : <ShelfForm id="shelf-form" initial={current} onSubmit={values => { void save.run(values) }} />}
    </RecordDialog>

    <ConfirmDialog                                            // 6. Delete asks first, over the record
      open={deleting}
      onOpenChange={setDeleting}
      destructive
      title={`Delete ${current?.name}?`}
      confirmLabel="Delete"
      onConfirm={async () => {
        await deleteShelf(shelf.state.id!)
        await refresh()
        shelf.close()
      }}
    />
  </>
}
```

The rules behind it:

1. `const shelf = useRecordDialog<string>()` lives in the screen component that renders the list.
2. A row calls `shelf.open(row.id)`; "New" calls `shelf.create()`. Open straight into the form
   with `shelf.open(id, 'edit')`.
3. ONE `<RecordDialog {...shelf.props}>`: view mode shows the detail, edit and create modes show
   the form. `shelf.state.mode` decides which; `shelf.state.id` says which record.
4. Save: write → refresh the collection → `shelf.open(saved.id)` (back to view mode, on the saved
   record — for a created one, its new id).
5. Cancel: `shelf.view()` while editing, `shelf.close()` while creating.
6. Delete: a `ConfirmDialog` over the record dialog; on success remove, refresh, `shelf.close()`.
7. A record's owned children (a shelf's books, an order's lines, a ticket's attachments) are
   sections inside the body, rendered in place — with their own small add/remove controls. A
   child's own create, view or edit replaces the dialog's body as a sub-view with a Back control;
   it never opens a second record dialog, a sheet or a separate screen on top. Only a
   `ConfirmDialog` stacks over a record dialog. A container whose page holds its own collections
   (a project's board) is a page, not a dialog — each of ITS records opens its own record dialog.
8. `busy` while a save runs: Escape, an outside click and the close button do nothing, the body and the footer are held, a
   progress line and a note say what goes on (`busyLabel`, `progress`; without a label the note comes after 0.7 s). `error`
   stands above the footer. All four come from the action (`useAction`, [controls](controls.md)).

The form's submit button sits in the footer and points at the form with `form="<form id>"`, so
the footer stays pinned while the form scrolls.

`RecordDialog` mounts its footer anew whenever the mode changes, so the Edit a person presses is
never turned into the form's submit button inside its own click (React would otherwise keep the
pressed element, and the browser would send the form the press just opened). It knows the mode only
from `{...dialog.props}` — always spread them. A dialog of your own that swaps a view footer for a
form footer gives the two `DialogFooter`s different `key`s for the same reason.

## WRONG

```tsx
// WRONG — a side Sheet, a panel under the list, an expanding row: not the standard record surface
<Sheet open={selected != null}><SheetContent side="right"><ShelfDetail shelf={selected} /></SheetContent></Sheet>
{selected && <ShelfDetail shelf={selected} />}                     // the detail rendered under the table
<tr onClick={() => setExpanded(row.id)}>…</tr>{expanded === row.id && <tr><td colSpan={4}><ShelfForm /></td></tr>}

// WRONG — a second record dialog opened from inside the first
<RecordDialog {...shelf.props} …>
  <BookList onOpen={id => book.open(id)} />
  <RecordDialog {...book.props} …>…</RecordDialog>
</RecordDialog>

// WRONG — the app's own vendored dialog, or the width as a class
import { Dialog, DialogContent } from '@/components/ui/dialog'
<DialogContent className="sm:max-w-3xl">                           // use size="lg" / "xl"

// WRONG — open state and mode kept by hand beside the hook, or a dialog per row
const [open, setOpen] = useState(false); const [editing, setEditing] = useState(false)
{rows.map(row => <RecordDialog key={row.id} open={openId === row.id} …>)}
```

## `RecordDialog`

Props `{ open, onOpenChange, mode?: 'view' | 'edit' | 'create', title, description?, size?:
DialogSize = 'lg', busy?, busyLabel?, progress?, error?, footer?, children, className?, testId? }`. Below 640px it is a
full-screen sheet (no rounding, `h-dvh`); from 640px up it is centred with its size's width and a
height cap. The header (title, optional description) and the footer stay pinned while the body
scrolls; the footer's buttons wrap, share a phone's width and are 44px tall on a coarse pointer or
below 768px. Without `description` the dialog declares none to Radix — no accessibility warning.

`useRecordDialog<Id = string>()` returns `{ state: { open, id?, mode }, props: { open,
onOpenChange, mode }, open(id, mode?), create(), edit(), view(), close() }`. Every function keeps
its identity, so effects that depend on one do not loop. `close()` (and Escape, outside click, the
close button) forgets the id; `create()` has none.

## `ConfirmDialog`

Props `{ open, onOpenChange, title, description?, confirmLabel, cancelLabel?, destructive?,
onConfirm, children?, testId? }`. An alert dialog: `role="alertdialog"`, focus starts on Cancel, an
outside click never closes it. Confirm is never disabled: while `onConfirm` runs it shows a spinner,
and a second press, Escape and Cancel do nothing. It closes when `onConfirm` resolves to `undefined`
or a truthy value; it stays open when it resolves to `false` (or another falsy value) or throws —
the action reports its own failure (a toast) and the person can read it and cancel. `cancelLabel`
defaults to the translated "Cancel".

## The primitives

`DialogContent` takes `size?: DialogSize` (default `md`), `showCloseButton?` (default `true`),
`closeLabel?` (default the translated "Close") and a `className` merged with tailwind-merge — so
`className="overflow-hidden p-0"` wins over the padding. It is capped to the viewport with inner
scroll; put what grows in `DialogBody` and the header and footer stay in view.

| `size` | Width from 640px up |
|---|---|
| `sm` | 28rem (`sm:max-w-md`) |
| `md` (default) | 32rem (`sm:max-w-lg`) |
| `lg` | 42rem (`sm:max-w-2xl`) — `RecordDialog`'s default |
| `xl` | 56rem (`sm:max-w-4xl`) |
| `2xl` | 64rem (`sm:max-w-5xl`) |
| `full` | the window less 2rem on each side, and as tall |

Below 640px every size is the window less 1rem on each side. The close button's centre sits 28px
from the top and right edges: 32px round with a mouse, 44px on a coarse pointer or below 768px.
`DialogHeader` keeps `pr-12` free for it. `DialogFooter` (and `AlertDialogFooter`) wraps and makes
its buttons 44px tall on a coarse pointer or below 768px; with a mouse they stay compact. On close,
focus returns to the element that had it when the dialog opened — also without a `Trigger`.

## `ModalHost`

```tsx
// the root layout, once (inside the router):
<NavLayout nav={nav}>{children}</NavLayout>
<ModalHost />
<Toaster />

// anywhere — the body renders its own DialogContent:
const letter = await ctx.modal().request<string>(({ modal }) => <DialogContent size="sm">
  <DialogHeader><DialogTitle>Pick</DialogTitle></DialogHeader>
  <DialogFooter><Button onClick={() => modal?.response('A')}>A</Button></DialogFooter>
</DialogContent>)                                   // 'A', or null after modal.cancel(), Escape or an outside click
```

A body may request another: it opens over it as a second dialog, and the lower one — still
mounted, its state intact — is in front again once the upper one is answered. Escape and an outside
click answer only the dialog in front. A record dialog belongs to its screen, not to `ctx.modal()`.

## Strings

The lib-tier `dialog` bundle — `close`, `cancel`, `confirm`, `edit`, `back`, `save` — in eight
languages (en, pl, ru, be, uk, es, de, fr). The dialogs read it in the current language and follow a
language switch; without an i18n instance (no `PanelApp`) they show English and never throw. An app
overrides a string with `i18nHelper.addI18nApp('de', 'dialog', { save: 'Sichern' }, { ns: LIB_NAMESPACE })`.
Labels the app passes (`title`, `confirmLabel`, footer buttons) are the app's own strings.

## DOM hooks and consumer setup

- `data-slot`: `dialog`, `dialog-trigger`, `dialog-overlay`, `dialog-content` (+ `data-size`),
  `dialog-header`, `dialog-body`, `dialog-footer`, `dialog-title`, `dialog-description`,
  `dialog-close` (the round button and anything wrapped in `DialogClose asChild`), and the
  `alert-dialog-*` set. They are a contract with consumer stylesheets — never renamed.
- `RecordDialog`: `data-record-dialog`, `data-mode`, `aria-busy` while busy, `data-testid` from
  `testId`. `ConfirmDialog`: `data-confirm-dialog`, test ids `confirm-dialog` (or `testId`),
  `confirm-cancel`, `confirm-submit`.
- Peers `@radix-ui/react-dialog` and `@radix-ui/react-alert-dialog`; the `@source` line for this
  package's `src` brings the classes (including `max-md:` and `pointer-coarse:`) into the app's
  stylesheet. Tokens read: `--background`, `--foreground`, `--border`, `--accent`,
  `--accent-foreground`, `--muted-foreground`, `--ring`, `--primary`, `--destructive`. The open and
  close animations use the shadcn `animate-in` utilities of the app's stylesheet (tw-animate-css).

Acceptance: `@owlmeans/web-panel`'s `dialog.spec.ts` (`bun test tests/dialog.spec.ts` in the
package; harness `/dialog`: `?lng=`, `?slow=1`, `?long=1|title`, `?bare=1`, `?dark=1`) checks open,
Escape, outside click, focus return, translated close labels, every size, the slots, the
full-screen sheet at 375 and the centred dialog at 1440, view → edit → save → view, busy, the
confirmation outcomes and `ModalHost`; `DIALOG_SHOTS_DIR=<dir> bun test tests/dialog-shots.spec.ts`
writes every scenario at 375, 768 and 1440, light and dark.
