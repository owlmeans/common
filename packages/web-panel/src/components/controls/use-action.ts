import { useCallback, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { logger } from '@owlmeans/log'
import type { ActionControl, ActionOptions, ActionReport, ActionState, ActionWork } from './types.js'

const log = logger('web-panel:action')

const IDLE: ActionState = { pending: false }

/**
 * One action of a screen that talks to a server: at most one run at a time, everything that shows it
 * driven by one state, and the person told how it ended — a toast on success and on failure.
 *
 *     const save = useAction(async (draft: Shelf) => {
 *       const saved = await api.update.call({ params: { id: draft.id }, body: draft })
 *       await shelves.save(saved)          // shown everywhere before it reports success
 *       shelf.view()
 *     }, { success: 'Shelf saved', failure: error => errorPhrase(error, 'Could not save the shelf.') })
 *
 *     <FormLock action={save} label="Saving…">…fields…</FormLock>
 *     <ActionButton action={save} busyLabel="Saving…" onClick={() => save.run(draft)}>Save</ActionButton>
 *
 * The entered values stay where they are when it fails. What the work throws never reaches the
 * person: `failure` says it in words, and the error itself goes to the log.
 */
export const useAction = <Input = void, Result = unknown>(
  work: ActionWork<Input, Result>, options: ActionOptions<Input, Result>,
): ActionControl<Input> => {
  const [state, setState] = useState<ActionState>(IDLE)
  const [error, setError] = useState<string>()
  // The state is for rendering; the ref answers a second press within the same frame.
  const running = useRef(false)
  // The latest work and words, so `run` keeps one identity however often the screen renders.
  const latest = useRef({ work, options })
  latest.current = { work, options }

  const report = useCallback<ActionReport>((progress, label) => {
    if (running.current) {
      setState({ pending: true, ...(progress != null ? { progress } : {}), ...(label != null ? { label } : {}) })
    }
  }, [])

  const reset = useCallback(() => { setError(undefined) }, [])

  const run = useCallback(async (input: Input): Promise<boolean> => {
    if (running.current) {
      return false
    }
    running.current = true
    setError(undefined)
    setState({ pending: true })
    try {
      const result = await latest.current.work(input, report)
      const { success } = latest.current.options
      const said = typeof success === 'function' ? success(result, input) : success
      if (said !== false && said !== '') {
        toast.success(said)
      }

      return true
    } catch (cause) {
      const { failure, toastFailure = true } = latest.current.options
      if (typeof failure === 'string') {
        log.error('Action failed', cause)
      }
      const said = typeof failure === 'function' ? failure(cause, input) : failure
      setError(said)
      if (toastFailure) {
        toast.error(said)
      }

      return false
    } finally {
      running.current = false
      setState(IDLE)
    }
  }, [report])

  return useMemo<ActionControl<Input>>(
    () => ({ ...state, ...(error != null ? { error } : {}), run, report, reset }),
    [state, error, run, report, reset],
  )
}
