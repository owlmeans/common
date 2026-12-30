import { useState } from 'react'
import type { FC } from 'react'
import {
  ActionButton, ActionProgress, CheckboxField, Field, FieldGroup, FormLock, RadioField, useAction,
} from '../../src/controls/index.js'
import type { ActionReport } from '../../src/controls/index.js'
import { RecordDialog, useRecordDialog } from '../../src/dialog/index.js'
import { Input } from '../../src/@/components/ui/input.js'

/**
 * The controls' scenarios. A run waits for `window.__controls.resolve(value)` / `.reject()`, and
 * `window.__controls.report(progress, label)` speaks for the work meanwhile.
 *
 * - `?bare=1` — the raw checkboxes a screen may still hold, no classes at all, and a record whose own form
 *   tells its failure at the top of the body, as screens written before `error` do.
 */
const LONG = 'Led a team of twelve through the replacement of the reading-room catalogue, from the first interviews with '
  + 'the librarians to the last migrated card, and wrote the guide every branch now follows when it opens a new shelf, '
  + 'moves a collection between floors or retires the volumes nobody has asked for in a decade.'
const WORDS = ['Short', 'A line of a middling length that still fits', LONG, `${LONG} ${LONG}`]

interface Held {
  resolve: (value?: unknown) => void
  reject: () => void
  report: ActionReport
}

const server = (report: ActionReport): Promise<unknown> => new Promise((resolve, reject) => {
  (window as unknown as { __controls: Held }).__controls = {
    resolve, reject: () => { reject(new Error('SELECT * FROM shelves: refused')) }, report,
  }
})

const Checks: FC = () => <section id="checks" className="flex flex-col gap-3 rounded-xl border p-4">
  {WORDS.map((label, index) => <CheckboxField key={index} label={label} defaultChecked={index % 2 === 0} />)}
  <CheckboxField label="With a hint" hint="Said under the words." />
  <CheckboxField label="Not available" disabled />
  <RadioField name="pick" label={LONG} defaultChecked />
  <RadioField name="pick" label="Another" />
</section>

/** What generated screens hold: a raw control straight in a label that is a flex row. */
const BareChecks: FC = () => <section id="bare-checks" className="flex flex-col gap-3 rounded-xl border p-4">
  {WORDS.map((label, index) => <label key={index} className="flex flex-row items-center gap-2 text-sm">
    <input type={index % 2 === 0 ? 'checkbox' : 'radio'} defaultChecked />{label}
  </label>)}
  <label className="flex gap-2"><input id="own-size" type="checkbox" className="size-6" />Its own size</label>
</section>

const Form: FC = () => {
  const [name, setName] = useState('Fiction')
  const [runs, setRuns] = useState(0)
  const save = useAction(async (draft: string, report) => {
    setRuns(count => count + 1)
    const answer = await server(report)

    return `${draft}${typeof answer === 'string' ? answer : ''}`
  }, { success: saved => `Saved ${saved}`, failure: 'Could not save the shelf. Please try again.' })

  return <section id="form" className="flex flex-col gap-4 rounded-xl border p-4">
    <FormLock action={save} label="Saving the shelf…" data-testid="lock">
      <Field label="Name" hint="As it stands on the shelf." required>
        <Input id="name" value={name} onChange={event => { setName(event.target.value) }} />
      </Field>
      <Field label="Location" error="Choose a hall."><Input id="location" /></Field>
      <FieldGroup legend="Links">
        <CheckboxField label={LONG} />
        <CheckboxField label="Reading room" />
      </FieldGroup>
    </FormLock>
    <div className="flex flex-wrap justify-end gap-2">
      <ActionButton id="save" action={save} busyLabel="Saving…" onClick={() => { void save.run(name) }}>Save</ActionButton>
      <ActionButton id="save-bar" variant="outline" indicator="bar" action={save} busyLabel="Saving…"
        onClick={() => { void save.run(name) }}>Save with a bar</ActionButton>
    </div>
    {save.error != null && <p id="save-error" role="alert">{save.error}</p>}
    <output id="runs">{runs}</output>
    <ActionProgress action={save} label="Saving the shelf…" data-testid="swap">
      <ActionButton id="swap-start" onClick={() => { void save.run(name) }}>Save, then a bar here</ActionButton>
    </ActionProgress>
    <ActionProgress progress={40} label="Reading your file…" data-testid="filled" />
  </section>
}

const Record: FC = () => {
  const shelf = useRecordDialog<string>()
  const save = useAction(async (_: void, report) => { await server(report) }, {
    success: false, failure: 'Could not save the shelf. Please try again.', toastFailure: false,
  })

  return <section id="record" className="rounded-xl border p-4">
    <ActionButton id="record-open" variant="outline" onClick={() => { shelf.open('r1', 'edit') }}>Open the record</ActionButton>
    <RecordDialog
      {...shelf.props} title="Edit Fiction" busy={save.pending} busyLabel="Saving…" progress={save.progress} error={save.error}
      footer={<>
        <ActionButton id="record-cancel" variant="outline" onClick={() => { shelf.close() }}>Cancel</ActionButton>
        <ActionButton id="record-save" action={save} onClick={() => { void save.run() }}>Save</ActionButton>
      </>}
    >
      <div className="flex flex-col gap-4">
        <Field label="Name"><Input id="record-name" defaultValue="Fiction" /></Field>
        <FieldGroup legend="Links">{WORDS.map((label, index) => <CheckboxField key={index} label={label} />)}</FieldGroup>
        <Field label="Notes"><Input id="record-notes" /></Field>
      </div>
    </RecordDialog>
  </section>
}

const BareRecord: FC = () => {
  const shelf = useRecordDialog<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const save = async () => {
    setBusy(true)
    try { await server(() => {}) } catch { setError('Could not save the shelf.') } finally { setBusy(false) }
  }

  return <section id="bare-record">
    <button id="bare-open" type="button" onClick={() => { shelf.open('r1', 'edit') }}>Open the record</button>
    <RecordDialog {...shelf.props} title="Edit Fiction" busy={busy}>
      {error != null && <p id="bare-error" role="alert">{error}</p>}
      {WORDS.concat(WORDS, WORDS).map((words, index) => <p key={index}>{words}</p>)}
      <button id="bare-save" type="button" onClick={() => { void save() }}>Save</button>
    </RecordDialog>
  </section>
}

export const ControlsScreen: FC = () => <main id="controls-page" className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
  <h1 className="text-xl font-semibold">Controls</h1>
  {new URLSearchParams(window.location.search).get('bare') === '1' ? <><BareChecks /><BareRecord /></> : <><Checks /><Form /><Record /></>}
</main>
