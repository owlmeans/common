import { useCallback, useRef, useState } from 'react'
import type { FC } from 'react'
import { Loader2Icon } from 'lucide-react'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '../../@/components/ui/alert-dialog.js'
import { Button } from '../../@/components/ui/button.js'
import { useDialogTranslate } from './translate.js'
import type { ConfirmDialogProps } from './types.js'

/**
 * "Are you sure?" in front of an action — an alert dialog (`role="alertdialog"`, focus on Cancel)
 * that may stack over a record dialog.
 *
 * Confirm is never disabled: while `onConfirm` runs it shows a spinner and further presses, Escape
 * and Cancel do nothing. The dialog closes when `onConfirm` resolves to `undefined` or a truthy
 * value, and stays open when it resolves to anything else (`false`) or throws — the caller has
 * already said why (a toast), and the person can read it and cancel.
 */
export const ConfirmDialog: FC<ConfirmDialogProps> = ({
  open, onOpenChange, title, description, confirmLabel, cancelLabel, destructive = false, onConfirm,
  children, testId,
}) => {
  const translate = useDialogTranslate()
  const [busy, setBusy] = useState(false)
  // The state is for rendering; the ref answers a second press within the same frame.
  const running = useRef(false)

  const confirm = useCallback(async () => {
    if (running.current) {
      return
    }
    running.current = true
    setBusy(true)
    let close = false
    try {
      const result = await onConfirm()
      close = result === undefined || Boolean(result)
    } catch (_) {
      // The action failed and said so itself: stay open so the person can read why and cancel.
    } finally {
      running.current = false
      setBusy(false)
    }
    if (close) {
      onOpenChange(false)
    }
  }, [onConfirm, onOpenChange])

  const change = useCallback((next: boolean) => {
    if (next || !running.current) {
      onOpenChange(next)
    }
  }, [onOpenChange])

  const hold = useCallback((event: Event) => {
    if (running.current) {
      event.preventDefault()
    }
  }, [])

  return <AlertDialog open={open} onOpenChange={change}>
    <AlertDialogContent
      data-confirm-dialog=""
      data-testid={testId ?? 'confirm-dialog'}
      aria-busy={busy ? true : undefined}
      onEscapeKeyDown={hold}
      {...(description == null ? { 'aria-describedby': undefined } : {})}
    >
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        {description != null && <AlertDialogDescription>{description}</AlertDialogDescription>}
      </AlertDialogHeader>
      {children}
      <AlertDialogFooter>
        <AlertDialogCancel data-testid="confirm-cancel" disabled={busy}>
          {cancelLabel ?? translate('cancel')}
        </AlertDialogCancel>
        <Button
          type="button"
          variant={destructive ? 'destructive' : 'default'}
          data-testid="confirm-submit"
          aria-busy={busy}
          onClick={() => { void confirm() }}
        >
          {busy && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
          {confirmLabel}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}
