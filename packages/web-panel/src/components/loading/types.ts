import type { StyledProps } from '../types.js'

export interface PanelLoadingProps extends Pick<StyledProps, 'className'> {
  /**
   * What a screen reader announces. Library strings come through props, so it is English unless the
   * application passes its own translation.
   */
  label?: string
  /** Fill the viewport (`min-h-dvh`) and centre the spinner in it — the shape of a whole page loading. */
  page?: boolean
  /**
   * How long the spinner waits before it shows, in milliseconds. A wait shorter than this paints
   * nothing at all, so a fast answer never flashes a spinner.
   */
  delay?: number
}
