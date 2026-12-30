import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import { useDialogTranslate } from '../dialog/translate.js'
import { BusyBar, percentOf } from './busy-bar.js'
import type { ActionProgressProps } from './types.js'

/**
 * A running action as a progress bar with one line of words, as tall as a button — so it stands in
 * for the button that started it: `children` (that button) shows while the action does not run, the
 * bar while it does. Without an `action` it is a bar of its own.
 */
export const ActionProgress: FC<ActionProgressProps> = ({ action, progress = action?.progress, label, className, children, ...props }) => {
  const translate = useDialogTranslate()
  if (action != null && !action.pending) {
    return children
  }
  const percent = percentOf(progress)

  return <div
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={percent}
    aria-label={typeof label === 'string' ? label : action?.label ?? translate('working')}
    data-action-progress=""
    {...props}
    className={cn('flex min-h-9 w-full max-w-md flex-col justify-center gap-1.5 text-sm max-md:min-h-11 pointer-coarse:min-h-11', className)}
  >
    <span className="flex items-baseline justify-between gap-3 text-muted-foreground">
      <span className="min-w-0 [overflow-wrap:anywhere]">{action?.label ?? label ?? translate('working')}</span>
      {percent != null && <span className="shrink-0 tabular-nums">{percent}%</span>}
    </span>
    <BusyBar progress={progress} className="h-1.5" />
  </div>
}
