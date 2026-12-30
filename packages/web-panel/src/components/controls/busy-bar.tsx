import { useEffect, useRef } from 'react'
import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import { BUSY_BAR_FRAMES, BUSY_BAR_MS, BUSY_BAR_STILL_FRAMES, BUSY_BAR_STILL_MS } from './consts.local.js'
import type { BusyBarProps } from './types.local.js'

/** A value as a whole percentage inside 0–100, else absent. */
export const percentOf = (progress: number | undefined): number | undefined =>
  progress == null || !Number.isFinite(progress) ? undefined : Math.round(Math.min(100, Math.max(0, progress)))

/**
 * The track every running action is shown on: filled to `progress`, or moving when nobody can tell.
 *
 * The movement is a Web Animation, not a `@keyframes` utility: a keyframe lives in the stylesheet of
 * the app that renders this, and an app that does not declare it would show a bar that stands still.
 */
export const BusyBar: FC<BusyBarProps> = ({ progress, className }) => {
  const percent = percentOf(progress)
  const moving = percent == null
  const bar = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const element = bar.current
    if (!moving || element == null || typeof element.animate !== 'function') {
      return
    }
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    const animation = element.animate(
      still ? BUSY_BAR_STILL_FRAMES : BUSY_BAR_FRAMES,
      { duration: still ? BUSY_BAR_STILL_MS : BUSY_BAR_MS, iterations: Infinity, easing: 'ease-in-out' },
    )

    return () => { animation.cancel() }
  }, [moving])

  return <span
    aria-hidden="true"
    data-busy-bar={moving ? 'moving' : 'filled'}
    className={cn('relative block h-1 w-full overflow-hidden rounded-full bg-primary/20', className)}
  >
    <span
      ref={bar}
      className={cn('absolute inset-y-0 left-0 block rounded-full bg-primary', moving ? 'w-1/3' : 'transition-[width] duration-300')}
      style={moving ? undefined : { width: `${percent}%` }}
    />
  </span>
}
