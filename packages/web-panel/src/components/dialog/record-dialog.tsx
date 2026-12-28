import { useCallback } from 'react'
import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import {
  Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '../../@/components/ui/dialog.js'
import { DialogContent } from './content.js'
import { RECORD_BODY, RECORD_CONTENT, RECORD_FOOTER, RECORD_HEADER, RECORD_TITLE } from './consts.local.js'
import type { RecordDialogProps } from './types.js'

/**
 * The standard dialog a record taken from a list opens in — its detail in `view` mode, its form
 * in `edit` / `create` mode, owned children as sections inside the body.
 *
 * Below 640px it is a full-screen sheet (no rounding, the dynamic viewport's height); from 640px
 * up it is centred with its size's width (default `lg`) and a height cap. Either way the header
 * and the optional footer stay pinned while the body scrolls. While `busy`, nothing dismisses it.
 * Drive it with `useRecordDialog()`: `<RecordDialog {...dialog.props} title={…}>`.
 */
export const RecordDialog: FC<RecordDialogProps> = ({
  open, onOpenChange, mode = 'view', title, description, size = 'lg', busy = false, footer, children,
  className, testId,
}) => {
  const change = useCallback((next: boolean) => {
    if (next || !busy) {
      onOpenChange(next)
    }
  }, [busy, onOpenChange])

  const hold = useCallback((event: Event) => {
    if (busy) {
      event.preventDefault()
    }
  }, [busy])

  return <Dialog open={open} onOpenChange={change}>
    <DialogContent
      size={size}
      data-record-dialog=""
      data-mode={mode}
      data-testid={testId}
      aria-busy={busy ? true : undefined}
      onEscapeKeyDown={hold}
      onPointerDownOutside={hold}
      onInteractOutside={hold}
      // No description: tell Radix so explicitly, or it warns about a missing one.
      {...(description == null ? { 'aria-describedby': undefined } : {})}
      className={cn(RECORD_CONTENT, className)}
    >
      <DialogHeader className={RECORD_HEADER}>
        <DialogTitle className={RECORD_TITLE}>{title}</DialogTitle>
        {description != null && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <DialogBody className={RECORD_BODY}>{children}</DialogBody>
      {/*
        Keyed by the mode, so a mode change mounts new buttons. React would otherwise keep the pressed button's
        element and only give it the next mode's props: an Edit pressed in view mode would become the form's
        submit button inside its own click, and the browser would then send the form the press just opened.
      */}
      {footer != null && <DialogFooter key={mode} className={RECORD_FOOTER}>{footer}</DialogFooter>}
    </DialogContent>
  </Dialog>
}
