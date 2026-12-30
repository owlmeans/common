import type { FC } from 'react'
import { Loader2Icon } from 'lucide-react'
import { cn } from '../../@/lib/utils.js'
import { BusyBar, percentOf } from './busy-bar.js'
import type { BusyNoteProps } from './types.local.js'

/** The small floating note over a held part of the page: what is going on, and how far it is. */
export const BusyNote: FC<BusyNoteProps> = ({ label, progress, bar = false, className, ...props }) => {
  const percent = percentOf(progress)

  return <div
    {...props}
    className={cn(
      'mx-auto flex w-fit max-w-full flex-col gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-sm text-foreground shadow-lg',
      className,
    )}
  >
    <span className="flex items-center gap-2">
      <Loader2Icon aria-hidden="true" className="size-4 shrink-0 text-primary motion-safe:animate-spin" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      {percent != null && <span className="shrink-0 tabular-nums text-muted-foreground">{percent}%</span>}
    </span>
    {bar && <BusyBar progress={progress} />}
  </div>
}
