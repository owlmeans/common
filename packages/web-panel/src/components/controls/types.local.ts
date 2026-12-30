import type { ComponentProps, ReactNode } from 'react'

export interface BusyBarProps {
  /** 0–100; absent: a bar that keeps moving. */
  progress?: number
  className?: string
}

/** The floating note of a held part: `BusyNote`. */
export interface BusyNoteProps extends Omit<ComponentProps<'div'>, 'children'> {
  /** What is going on. */
  label: ReactNode
  /** 0–100; absent when nobody can tell. */
  progress?: number
  /** Draw the bar under the words. Default `false`: the host draws its own. */
  bar?: boolean
}
