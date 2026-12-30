---
name: controls
description: The ./controls subpath — the fixed-size checkbox and radio with their fields, Field and FieldGroup, and the feedback of a server action — useAction (one run at a time, a toast on success and on failure), ActionButton, ActionProgress and FormLock.
metadata:
  purposes: form, feedback
  mentions: useAction, ActionButton, ActionProgress, FormLock, Checkbox, Radio, CheckboxField, RadioField, Field, FieldGroup, busyLabel, @owlmeans/web-panel/controls
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/web-panel — Controls and action feedback

## Subpath: `./controls`

```ts
import {
  useAction, ActionButton, ActionProgress, FormLock,
  Checkbox, Radio, CheckboxField, RadioField, Field, FieldGroup,
} from '@owlmeans/web-panel/controls'
```

The package root does not re-export it. Tailwind must scan the package's `src` (see the core skill).

| Job | Use |
|---|---|
| Any action of a person that calls the server | `useAction(work, { success, failure })` — never a hand-kept `busy` / `error` pair |
| The button that starts it | `ActionButton action={save} busyLabel="Saving…"` — a spinner, or `indicator="bar"` |
| Work of more than a moment (an upload, a file read, a model's answer) | `ActionProgress action={read} label="Reading your file…">{the button}</ActionProgress>` — the bar takes the button's place |
| The form while it works | `FormLock action={save} label="Saving the shelf…">{fields}</FormLock>`; in a `RecordDialog` its own `busy` does it |
| A yes/no with words beside it | `CheckboxField label="…"`; one of a few: `RadioField name="…" label="…"` |
| A box alone (a table's row) | `Checkbox`, `Radio` |
| A label, a control, a hint, an error | `Field label hint error required`; controls about one thing: `FieldGroup legend` |

## An action — `useAction`

```tsx
const save = useAction(async (draft: ShelfDraft) => {
  const saved = await saveShelf(draft)
  await refresh()
  shelf.open(saved.id)
}, { success: 'Shelf saved', failure: error => errorPhrase(error, 'Could not save the shelf.') })

<FormLock action={save} label="Saving the shelf…">
  <Field label="Name" required><Input value={name} onChange={…} /></Field>
</FormLock>
<ActionButton action={save} busyLabel="Saving…" onClick={() => { void save.run(draft) }}>Save</ActionButton>
```

- It answers `{ pending, progress?, label?, error?, run(input), report, reset }`. `run` never rejects: `true` when it
  succeeded, `false` when it failed or runs already. A second press starts no second run, so `save.run` is
  `ConfirmDialog`'s `onConfirm` as it stands.
- **Both ends are required words.** `success` and `failure` are toasts (one `Toaster` in the layout). `success: false` says
  nothing — only where the result itself appears in front of the person. The failure is a sentence for a person, never the
  error's own text; the error is logged. `toastFailure: false` keeps it in `error` alone, for a form that shows it.
- **Progress**: the work's second argument reports it — `report(40, 'Uploading…')`, `report(undefined, 'Reading your file…')`
  where nobody can tell how far it is. The button, `ActionProgress`, `FormLock` and the dialog all read it off the action.
- A job on the server: poll or watch its record inside the action and `report` its step, or — where the page may be left —
  show `ActionProgress label=…` by the record's own state, not by the action.

## The record dialog

`RecordDialog` takes the action's fields: `busy={save.pending} busyLabel="Saving…" progress={save.progress} error={save.error}`.
While busy nothing closes it, the body and the footer are held and dimmed, a line runs under the header and a note says what
goes on (at once with a `busyLabel`; without one after 0.7 s, "Working…"). `error` is pinned above the footer; a
`role="alert"` a form shows in its own body is scrolled into view when the work ends.

## Checkboxes and radios

One size everywhere: **16px**, whatever stands beside them; the words wrap, the box never shrinks. On touch screens a field's
line is at least 44px tall. The panel's root applies the same size to a raw `<input type="checkbox">` inside it that names no
size of its own, so a screen written without these parts is not worse — a new one uses `CheckboxField`.

## WRONG

```tsx
const [busy, setBusy] = useState(false)                                  // by hand: no toast, a second run, a lost error
<button disabled={busy} onClick={save}>Save</button>                     // dims, says nothing
toast.error(String(error))                                               // the error's own text
<label><input type="checkbox" className="w-full" />{long text}</label>   // a box sized by its row
<FormLock action={save}>…</FormLock> inside a busy RecordDialog          // held twice
```
