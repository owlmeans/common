import { useCallback } from 'react'
import type { FC, MouseEvent } from 'react'
import { Loader2Icon } from 'lucide-react'
import { cn } from '../../@/lib/utils.js'
import { buttonVariants } from '../../@/components/ui/button.js'
import { BusyBar, percentOf } from './busy-bar.js'
import { ACTION_VARIANTS } from './consts.local.js'
import type { ActionButtonProps } from './types.js'

/**
 * The button that starts a server action and shows that it runs: a spinner beside its words
 * (`indicator="spinner"`, the default) or a progress bar along its foot (`"bar"`) — the same box
 * either way, so nothing around it moves.
 *
 * While the action runs it stays focusable and says so (`aria-disabled`, `aria-busy`), and a press —
 * a submit included — does nothing. Its default `type` is `button`; a form's own button says
 * `type="submit"`.
 */
export const ActionButton: FC<ActionButtonProps> = ({
  action, pending = action?.pending ?? false, progress = action?.progress, busyLabel, indicator = 'spinner',
  variant = 'primary', type = 'button', className, children, onClick, ...props
}) => {
  const press = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (pending) {
      event.preventDefault()
      event.stopPropagation()

      return
    }
    onClick?.(event)
  }, [pending, onClick])
  const percent = percentOf(progress)
  const words = pending ? action?.label ?? busyLabel ?? children : children

  return <button
    data-slot="button"
    data-action-button={indicator}
    data-pending={pending ? '' : undefined}
    type={type}
    aria-busy={pending ? true : undefined}
    aria-disabled={pending ? true : undefined}
    {...props}
    onClick={press}
    className={cn(
      variant !== 'plain' && buttonVariants({ variant: ACTION_VARIANTS[variant] }),
      'relative max-md:min-h-11 pointer-coarse:min-h-11',
      pending && 'cursor-progress opacity-80',
      pending && indicator === 'bar' && 'overflow-hidden',
      className,
    )}
  >
    {pending && indicator === 'spinner' && <Loader2Icon
      aria-hidden="true" data-action-spinner="" className="size-4 shrink-0 motion-safe:animate-spin"
    />}
    {words}
    {pending && percent != null && <span className="tabular-nums">{percent}%</span>}
    {pending && indicator === 'bar' && <BusyBar
      progress={progress}
      className="pointer-events-none absolute inset-x-0 bottom-0 rounded-none bg-current/25 [&>span]:rounded-none [&>span]:bg-current"
    />}
  </button>
}
