import { useState } from 'react'
import type { FC } from 'react'
import type { ModalBodyProps } from '@owlmeans/client'
import { useContext, useLanguage } from '../../src/index.js'
import {
  ConfirmDialog, Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader,
  DialogTitle, DialogTrigger, ModalHost, RecordDialog, useRecordDialog,
} from '../../src/dialog/index.js'
import type { DialogSize } from '../../src/dialog/index.js'
import { Button } from '../../src/@/components/ui/button.js'
import { Input } from '../../src/@/components/ui/input.js'
import { Label } from '../../src/@/components/ui/label.js'

/**
 * The dialogs' scenarios, picked by query parameters:
 *
 * - `?lng=<lng>` — the language the i18n instance starts in (written to `owlmeans-lng` first);
 * - `?slow=1` — a record save and a confirmation wait for `window.__dialogRelease(value)`;
 * - `?form=1` — the record's Save is the form's own submit button (`type="submit" form=…`), not a click handler;
 * - `?long=1` — the record view holds far more than a screen;
 * - `?long=title` — a title long enough to wrap beside the close button;
 * - `?bare=1` — mounted with no `PanelApp` and no i18n instance at all (mount.tsx);
 * - `?dark=1` — `.dark` on the document element.
 */
const params = new URLSearchParams(window.location.search)
const slow = params.get('slow') === '1'
const formSave = params.get('form') === '1'
const long = params.get('long')
const lng = params.get('lng')

if (params.get('dark') === '1') {
  document.documentElement.classList.add('dark')
}
if (lng != null) {
  try {
    localStorage.setItem('owlmeans-lng', lng)
  } catch (_) { /* no storage: the default language */ }
}

interface Released { __dialogRelease?: (value?: unknown) => void }

/** A promise the spec settles through `window.__dialogRelease(value)` — the harness's slow server. */
const held = <T,>(): Promise<T> => new Promise<T>(resolve => {
  (window as unknown as Released).__dialogRelease = value => { resolve(value as T) }
})

interface Shelf { id: string, name: string, location: string, notes: string }

const INITIAL: Shelf[] = [
  { id: 'r1', name: 'Fiction', location: 'Hall A', notes: 'Novels and short stories, sorted by author.' },
  { id: 'r2', name: 'History', location: 'Hall B', notes: 'Ancient to modern, one bay per century.' },
  {
    id: 'r3',
    name: long === 'title' ? 'Reference works, atlases, encyclopaedias and the long-running periodicals archive' : 'Reference',
    location: 'Reading room', notes: 'Not for loan.',
  },
]

const SIZES: DialogSize[] = ['sm', 'md', 'lg', 'xl', '2xl', 'full']

/** The fields of a shelf, read-only — what the record dialog shows in view mode. */
const ShelfDetail: FC<{ shelf: Shelf }> = ({ shelf }) => <dl id="shelf-detail" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
  <dt className="text-muted-foreground">Name</dt><dd data-field="name">{shelf.name}</dd>
  <dt className="text-muted-foreground">Location</dt><dd data-field="location">{shelf.location}</dd>
  <dt className="text-muted-foreground">Notes</dt><dd data-field="notes">{shelf.notes}</dd>
  {long === '1' && Array.from({ length: 40 }, (_, index) => <div key={index} className="contents">
    <dt className="text-muted-foreground">Copy {index + 1}</dt>
    <dd>Acquired in {1990 + index}, condition {index % 3 === 0 ? 'good' : 'fair'}.</dd>
  </div>)}
</dl>

/** The form — edit and create mode. */
const ShelfForm: FC<{ draft: Shelf, onChange: (draft: Shelf) => void, onSubmit?: () => void }> = ({ draft, onChange, onSubmit }) =>
  <form id="shelf-form" className="flex flex-col gap-4" onSubmit={event => { event.preventDefault(); onSubmit?.() }}>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="shelf-name">Name</Label>
      <Input id="shelf-name" value={draft.name} onChange={event => { onChange({ ...draft, name: event.target.value }) }} />
    </div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="shelf-location">Location</Label>
      <Input id="shelf-location" value={draft.location} onChange={event => { onChange({ ...draft, location: event.target.value }) }} />
    </div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="shelf-notes">Notes</Label>
      <Input id="shelf-notes" value={draft.notes} onChange={event => { onChange({ ...draft, notes: event.target.value }) }} />
    </div>
  </form>

/** The canonical list → record pattern, exactly as the skill teaches it. */
const Shelves: FC = () => {
  const [shelves, setShelves] = useState<Shelf[]>(INITIAL)
  const shelf = useRecordDialog<string>()
  const [draft, setDraft] = useState<Shelf>({ id: '', name: '', location: '', notes: '' })
  const [saving, setSaving] = useState(false)
  const [saves, setSaves] = useState(0)
  const [deleting, setDeleting] = useState(false)
  const current = shelves.find(entry => entry.id === shelf.state.id)

  const startEdit = () => {
    if (current != null) {
      setDraft(current)
    }
    shelf.edit()
  }
  const startCreate = () => {
    setDraft({ id: '', name: '', location: '', notes: '' })
    shelf.create()
  }
  const save = async () => {
    setSaves(count => count + 1)
    setSaving(true)
    if (slow) {
      await held()
    }
    const saved = draft.id === '' ? { ...draft, id: `r${shelves.length + 1}` } : draft
    setShelves(list => list.some(entry => entry.id === saved.id)
      ? list.map(entry => entry.id === saved.id ? saved : entry)
      : [...list, saved])
    setSaving(false)
    shelf.open(saved.id)
  }

  const title = shelf.state.mode === 'create' ? 'New shelf'
    : shelf.state.mode === 'edit' ? `Edit ${current?.name ?? ''}` : current?.name ?? ''

  return <section id="records" className="flex flex-col gap-3 rounded-xl border p-4">
    <div className="flex items-center justify-between">
      <h2 className="font-semibold">Shelves</h2>
      <Button id="record-new" size="sm" onClick={startCreate}>New shelf</Button>
    </div>
    <table className="w-full text-sm">
      <tbody>
        {shelves.map(entry => <tr key={entry.id} className="border-t">
          <td className="py-2" data-row-name={entry.id}>{entry.name}</td>
          <td className="py-2 text-right">
            <Button variant="outline" size="sm" data-open={entry.id} onClick={() => { shelf.open(entry.id) }}>Open</Button>
          </td>
        </tr>)}
      </tbody>
    </table>
    <output id="record-state">{JSON.stringify(shelf.state)}</output>
    <output id="record-saves">{saves}</output>

    <RecordDialog
      {...shelf.props}
      title={title}
      {...(shelf.state.mode === 'view' && current != null ? { description: current.location } : {})}
      busy={saving}
      testId="record-dialog"
      footer={shelf.state.mode === 'view'
        ? <>
          <Button variant="outline" id="record-delete" className="sm:mr-auto" onClick={() => { setDeleting(true) }}>Delete</Button>
          <Button id="record-edit" onClick={startEdit}>Edit</Button>
        </>
        : <>
          <Button
            variant="outline" id="record-cancel"
            onClick={shelf.state.mode === 'create' ? shelf.close : shelf.view}
          >Cancel</Button>
          {formSave
            ? <Button id="record-save" type="submit" form="shelf-form" aria-busy={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            : <Button id="record-save" aria-busy={saving} onClick={() => { void save() }}>{saving ? 'Saving…' : 'Save'}</Button>}
        </>}
    >
      {shelf.state.mode === 'view'
        ? current != null && <>
          <ShelfDetail shelf={current} />
          {/* An owned collection — rendered in place, as a section of the body. */}
          <section id="shelf-books" className="mt-5 flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Books on this shelf</h3>
            <ul className="list-disc pl-5 text-sm"><li>First book</li><li>Second book</li></ul>
          </section>
        </>
        : <ShelfForm draft={draft} onChange={setDraft} {...(formSave ? { onSubmit: () => { void save() } } : {})} />}
    </RecordDialog>

    <ConfirmDialog
      open={deleting}
      onOpenChange={setDeleting}
      title={`Delete ${current?.name ?? 'this shelf'}?`}
      description="The shelf and its list of books are removed."
      confirmLabel="Delete"
      destructive
      testId="record-delete-confirm"
      onConfirm={() => {
        setShelves(list => list.filter(entry => entry.id !== shelf.state.id))
        shelf.close()
      }}
    />
  </section>
}

type ConfirmMode = 'ok' | 'false' | 'throw' | 'slow'

/** A confirmation whose action succeeds, refuses, throws or waits — picked by a button. */
const Confirmation: FC = () => {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<ConfirmMode>('ok')
  const [calls, setCalls] = useState(0)

  const onConfirm = async (): Promise<unknown> => {
    setCalls(count => count + 1)
    switch (mode) {
      case 'false': return false
      case 'throw': throw new Error('refused by the harness')
      case 'slow': return held<unknown>()
      default: return undefined
    }
  }

  return <section id="confirm" className="flex flex-wrap items-center gap-2 rounded-xl border p-4">
    {(['ok', 'false', 'throw', 'slow'] as ConfirmMode[]).map(next =>
      <Button key={next} variant={mode === next ? 'default' : 'outline'} size="sm" id={`confirm-mode-${next}`}
        onClick={() => { setMode(next) }}>{next}</Button>)}
    <Button id="open-confirm" size="sm" onClick={() => { setOpen(true) }}>Archive…</Button>
    <output id="confirm-calls">{calls}</output>
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Archive the project?"
      confirmLabel="Archive"
      onConfirm={onConfirm}
    />
  </section>
}

/** A body for `ctx.modal().request(…)`: it renders its own `DialogContent`. */
const PickLetter: FC<ModalBodyProps> = ({ modal }) => <DialogContent size="sm" data-testid="modal-body">
  <DialogHeader>
    <DialogTitle>Pick a letter</DialogTitle>
    <DialogDescription>The request resolves with the letter.</DialogDescription>
  </DialogHeader>
  <DialogFooter>
    <Button variant="outline" id="modal-cancel" onClick={() => { modal?.cancel() }}>Cancel</Button>
    <Button id="modal-pick-a" onClick={() => { modal?.response('A') }}>A</Button>
  </DialogFooter>
</DialogContent>

/** The upper body of a stacked request: it opens over the body that requested it. */
const PickAnother: FC<ModalBodyProps> = ({ modal }) => <DialogContent size="sm" data-testid="modal-upper-body">
  <DialogHeader>
    <DialogTitle>Pick another letter</DialogTitle>
    <DialogDescription>Requested from inside the first dialog.</DialogDescription>
  </DialogHeader>
  <DialogFooter>
    <Button variant="outline" id="modal-upper-cancel" onClick={() => { modal?.cancel() }}>Cancel</Button>
    <Button id="modal-upper-pick-b" onClick={() => { modal?.response('B') }}>B</Button>
  </DialogFooter>
</DialogContent>

/** The lower body of a stacked request: what the upper one answers lands in its own state. */
const PickWithAnother: FC<ModalBodyProps> = ({ modal }) => {
  const [another, setAnother] = useState('')

  return <DialogContent size="sm" data-testid="modal-lower-body">
    <DialogHeader>
      <DialogTitle>Pick a letter, or ask for another</DialogTitle>
      <DialogDescription>The second request opens over this one.</DialogDescription>
    </DialogHeader>
    <DialogBody><output id="modal-another">{another}</output></DialogBody>
    <DialogFooter>
      <Button variant="outline" id="modal-ask" onClick={() => {
        setAnother('pending')
        void modal?.request<string>(PickAnother).then(value => { setAnother(JSON.stringify(value)) })
      }}>Ask another</Button>
      <Button id="modal-lower-pick-a" onClick={() => { modal?.response('A') }}>A</Button>
    </DialogFooter>
  </DialogContent>
}

/** `ModalHost` and a request through the context's modal service — alone, or with one stacked on it. */
const ModalRequest: FC = () => {
  const context = useContext()
  const [result, setResult] = useState('')

  return <section id="modal" className="flex items-center gap-2 rounded-xl border p-4">
    <Button id="modal-request" size="sm" onClick={() => {
      setResult('pending')
      void context.modal().request<string>(PickLetter).then(value => { setResult(JSON.stringify(value)) })
    }}>Request a letter</Button>
    <Button id="modal-stack" size="sm" variant="outline" onClick={() => {
      setResult('pending')
      void context.modal().request<string>(PickWithAnother).then(value => { setResult(JSON.stringify(value)) })
    }}>Request with a follow-up</Button>
    <output id="modal-result">{result}</output>
    <ModalHost />
  </section>
}

/** Switches the instance's language — the close label must follow without a reload. */
const LanguageSwitch: FC = () => {
  const [current, setLanguage] = useLanguage()

  return <div className="flex items-center gap-2 text-sm">
    <output id="language">{current}</output>
    <Button variant="outline" size="sm" id="lng-de" onClick={() => { void setLanguage('de') }}>Deutsch</Button>
  </div>
}

export const DialogScreen: FC<{ bare?: boolean }> = ({ bare = false }) => {
  const [size, setSize] = useState<DialogSize | null>(null)

  return <main id="dialog-page" className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
    <h1 className="text-xl font-semibold">Dialogs</h1>
    {!bare && <LanguageSwitch />}

    <section id="primitives" className="flex flex-wrap items-center gap-2 rounded-xl border p-4">
      <Dialog>
        <DialogTrigger asChild><Button id="open-basic" size="sm">Open dialog</Button></DialogTrigger>
        <DialogContent data-testid="basic-dialog">
          <DialogHeader>
            <DialogTitle>Basic dialog</DialogTitle>
            <DialogDescription>A plain dialog built from the primitives.</DialogDescription>
          </DialogHeader>
          <DialogBody><p className="text-sm">Body text that would scroll if it were long.</p></DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" id="basic-cancel">Cancel</Button></DialogClose>
            <DialogClose asChild><Button id="basic-done">Done</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog>
        <DialogTrigger asChild><Button id="open-custom-close" variant="outline" size="sm">Custom close label</Button></DialogTrigger>
        <DialogContent closeLabel="Dismiss" aria-describedby={undefined} data-testid="custom-close-dialog">
          <DialogHeader><DialogTitle>Custom close label</DialogTitle></DialogHeader>
        </DialogContent>
      </Dialog>

      {SIZES.map(next => <Button key={next} variant="outline" size="sm" id={`open-size-${next}`}
        onClick={() => { setSize(next) }}>{next}</Button>)}
      <Dialog open={size != null} onOpenChange={open => { if (!open) setSize(null) }}>
        <DialogContent size={size ?? 'md'} data-testid="size-dialog" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>Size {size}</DialogTitle></DialogHeader>
          <DialogBody><p className="text-sm">The width follows the size from 640px up.</p></DialogBody>
        </DialogContent>
      </Dialog>
    </section>

    <Shelves />
    <Confirmation />
    {!bare && <ModalRequest />}
  </main>
}
