import { useCallback, useEffect, useRef } from 'react'
import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import {
  Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '../../@/components/ui/dialog.js'
import { BusyBar } from '../controls/busy-bar.js'
import { BusyNote } from '../controls/busy-note.js'
import { useHeld } from '../controls/use-held.js'
import { useLasting } from '../controls/use-lasting.js'
import { DialogContent } from './content.js'
import {
  RECORD_BODY, RECORD_BUSY, RECORD_BUSY_AFTER_MS, RECORD_CONTENT, RECORD_ERROR, RECORD_FOOTER, RECORD_HEADER, RECORD_HELD, RECORD_TITLE,
} from './consts.local.js'
import { useDialogTranslate } from './translate.js'
import type { RecordDialogProps } from './types.js'
import type { RecordSurfaceProps } from './types.local.js'

/**
 * What stands under the header: the progress line while the dialog is busy with a note of what goes on,
 * the held body and footer, and the failure pinned above the footer. A component of its own, because it
 * mounts with the content: a dialog that opens busy is held from its first paint.
 *
 * A form that tells its failure in its own body (`<p role="alert">`) may tell it out of sight, above
 * the button that was pressed: once the work is over, the body is scrolled to it.
 */
const RecordSurface: FC<RecordSurfaceProps> = ({ busy, busyLabel, progress, error, mode, footer, children }) => {
  const translate = useDialogTranslate()
  const held = useHeld<HTMLDivElement>(busy)
  const lasting = useLasting(busy, RECORD_BUSY_AFTER_MS)
  const worked = useRef(false)

  useEffect(() => {
    if (!busy && worked.current) {
      held.current?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: 'nearest' })
    }
    worked.current = busy
  }, [busy, held])

  return <>
    {busy && <div role="status" data-record-busy="" className={RECORD_BUSY}>
      <BusyBar progress={progress} className="h-1 rounded-none" />
      {busyLabel != null || lasting
        ? <div className="pointer-events-none absolute inset-x-4 top-full z-10 mt-3">
          <BusyNote data-record-busy-note="" progress={progress} label={busyLabel ?? translate('working')} />
        </div>
        : <span className="sr-only">{translate('working')}</span>}
    </div>}
    <div ref={held} data-record-held={busy ? '' : undefined} className={RECORD_HELD}>
      <DialogBody className={cn(RECORD_BODY, busy && 'select-none opacity-50')}>{children}</DialogBody>
      {error != null && error !== '' && <p role="alert" data-record-error="" className={RECORD_ERROR}>{error}</p>}
      {/*
        Keyed by the mode, so a mode change mounts new buttons. React would otherwise keep the pressed button's
        element and only give it the next mode's props: an Edit pressed in view mode would become the form's
        submit button inside its own click, and the browser would then send the form the press just opened.
      */}
      {footer != null && <DialogFooter key={mode} className={RECORD_FOOTER}>{footer}</DialogFooter>}
    </div>
  </>
}

/**
 * The standard dialog a record taken from a list opens in — its detail in `view` mode, its form
 * in `edit` / `create` mode, owned children as sections inside the body.
 *
 * Below 640px it is a full-screen sheet (no rounding, the dynamic viewport's height); from 640px
 * up it is centred with its size's width (default `lg`) and a height cap. Either way the header
 * and the optional footer stay pinned while the body scrolls. While `busy`, nothing dismisses it, a
 * progress line runs under the header and the body and footer are visibly held; `error` is pinned above
 * the footer, in view wherever the body is scrolled.
 * Drive it with `useRecordDialog()`: `<RecordDialog {...dialog.props} title={…}>`.
 */
export const RecordDialog: FC<RecordDialogProps> = ({
  open, onOpenChange, mode = 'view', title, description, size = 'lg', busy = false, busyLabel,
  progress, error, footer, children, className, testId,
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
      <RecordSurface {...{ busy, busyLabel, progress, error, mode, footer }}>{children}</RecordSurface>
    </DialogContent>
  </Dialog>
}
