import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import { useDialogTranslate } from '../dialog/translate.js'
import { BusyNote } from './busy-note.js'
import { useHeld } from './use-held.js'
import type { FormLockProps } from './types.js'

/**
 * A form (or any part of a page) visibly held while the server works: its content dims and is out of
 * reach — pointer, keyboard, screen reader — and a small note says what is going on, with a bar that
 * fills or keeps moving. The note stays in view while the held part is scrolled and moves nothing.
 *
 * The values stay as they are, and the focus returns to the control it was on. Inside a
 * `RecordDialog` it is not needed: the dialog's own `busy` holds its body the same way.
 */
export const FormLock: FC<FormLockProps> = ({
  action, locked = action?.pending ?? false, progress = action?.progress, label, className, children, ...props
}) => {
  const translate = useDialogTranslate()
  const held = useHeld<HTMLDivElement>(locked)

  return <div
    data-form-lock={locked ? 'locked' : 'open'}
    aria-busy={locked ? true : undefined}
    {...props}
    tabIndex={-1}
    className={cn('relative min-w-0 outline-none', className)}
  >
    {locked && <div className="pointer-events-none sticky top-16 z-10 h-0">
      <BusyNote bar role="status" data-form-lock-note="" progress={progress} label={action?.label ?? label ?? translate('working')} />
    </div>}
    <div
      ref={held}
      data-form-lock-body=""
      className={cn('flex min-w-0 flex-col gap-4 transition-opacity duration-150', locked && 'select-none opacity-50')}
    >
      {children}
    </div>
  </div>
}
