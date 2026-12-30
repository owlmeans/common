import type { ActionButtonVariant } from './types.js'

/** The one size of a checkbox and of a radio button, everywhere: 16px, never squeezed by the text beside it. */
export const CHECK_BOX = 'size-4 min-w-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50'

/**
 * The line of a checkbox and its words: the box on the first line of the text, the whole line the
 * target, 44px tall under a finger. The box's half-pixel offset centres it on a 20px line.
 */
export const CHECK_LINE = [
  'flex min-w-0 cursor-pointer items-start gap-2 text-sm font-normal',
  'has-[:disabled]:cursor-not-allowed max-md:min-h-11 max-md:py-3 pointer-coarse:min-h-11 pointer-coarse:py-3',
].join(' ')

/** The panel button variant each `ActionButton` look is drawn with. */
export const ACTION_VARIANTS = {
  primary: 'default', outline: 'outline', ghost: 'ghost', destructive: 'destructive',
} as const satisfies Record<Exclude<ActionButtonVariant, 'plain'>, string>

/** How the moving bar runs: one third of the track, across it and out. */
export const BUSY_BAR_FRAMES: Keyframe[] = [{ transform: 'translateX(-100%)' }, { transform: 'translateX(300%)' }]

/** The same wait for a person who asked for reduced motion: the bar breathes in place. */
export const BUSY_BAR_STILL_FRAMES: Keyframe[] = [{ opacity: 0.4 }, { opacity: 1 }, { opacity: 0.4 }]

export const BUSY_BAR_MS = 1500
export const BUSY_BAR_STILL_MS = 3000
