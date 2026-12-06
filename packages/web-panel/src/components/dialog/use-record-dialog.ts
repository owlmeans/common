import { useCallback, useMemo, useState } from 'react'
import type { RecordDialogBinding, RecordDialogControl, RecordDialogState } from './types.js'

/**
 * The state of a screen's ONE record dialog: which record it shows and in which mode.
 *
 * A row calls `open(id)`, "New" calls `create()`, the dialog's Edit / Cancel call `edit()` /
 * `view()`, a save ends in `open(saved.id)`. Every function keeps its identity across renders, so
 * an effect depending on one never loops. `close()` forgets the record.
 */
export const useRecordDialog = <Id = string>(): RecordDialogControl<Id> => {
  const [state, setState] = useState<RecordDialogState<Id>>({ open: false, mode: 'view' })

  const open = useCallback((id: Id, mode: 'view' | 'edit' = 'view') => {
    setState({ open: true, id, mode })
  }, [])

  const create = useCallback(() => {
    setState({ open: true, mode: 'create' })
  }, [])

  const edit = useCallback(() => {
    setState(current => current.open ? { ...current, mode: 'edit' } : current)
  }, [])

  const view = useCallback(() => {
    setState(current => current.open ? { ...current, mode: 'view' } : current)
  }, [])

  const close = useCallback(() => {
    setState(current => current.open || current.id !== undefined ? { open: false, mode: current.mode } : current)
  }, [])

  const onOpenChange = useCallback((next: boolean) => {
    if (!next) {
      close()
    }
  }, [close])

  const props = useMemo<RecordDialogBinding>(
    () => ({ open: state.open, onOpenChange, mode: state.mode }), [state.open, state.mode, onOpenChange]
  )

  return useMemo<RecordDialogControl<Id>>(
    () => ({ state, props, open, create, edit, view, close }), [state, props, open, create, edit, view, close]
  )
}
