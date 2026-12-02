import { useEffect, useState, type FC } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '../../@/lib/utils.js'
import { PANEL_LOADING_DELAY_MS, PANEL_LOADING_LABEL } from './consts.js'
import type { PanelLoadingProps } from './types.js'

/**
 * A neutral loading state: a status region that shows a spinner once `delay` has passed.
 *
 * The region itself is there from the first paint — it is what holds the place of whatever is
 * loading — but nothing is drawn in it until the wait has outlasted `delay`, so an answer that
 * arrives in the same breath never flashes a spinner.
 */
export const PanelLoading: FC<PanelLoadingProps> = ({
  label = PANEL_LOADING_LABEL, page = false, delay = PANEL_LOADING_DELAY_MS, className,
}) => {
  const [shown, setShown] = useState(delay <= 0)

  useEffect(() => {
    if (delay <= 0) {
      return
    }
    const timer = setTimeout(() => setShown(true), delay)

    return () => clearTimeout(timer)
  }, [delay])

  return <div
    role="status"
    aria-live="polite"
    data-panel-loading
    className={cn('flex flex-1 items-center justify-center p-4', page && 'min-h-dvh', className)}
  >
    {shown && <Loader2 aria-hidden data-panel-loading-spinner className="size-6 text-muted-foreground motion-safe:animate-spin" />}
    <span className="sr-only">{label}</span>
  </div>
}
