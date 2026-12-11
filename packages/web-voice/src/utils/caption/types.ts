/** The text box a live caption overlays, measured in CSS pixels. */
export interface VoiceCaptionMeasure {
  /** The box's border-box height. */
  height: number
  paddingTop: number
  paddingBottom: number
  borderTop: number
  borderBottom: number
  borderLeft: number
  borderRight: number
  /** The box's bottom-left corner radius. */
  radiusLeft: number
  /** The box's bottom-right corner radius. */
  radiusRight: number
  /** The line height of the box's own text. */
  lineHeight: number
  /** The root font size: the caption's own sizes are in rem. */
  rem: number
}

/** Where the caption strip sits inside the box, and the room the box keeps for it. */
export interface VoiceCaptionGeometry {
  /** The lines the strip shows: the most, up to the maximum, that still leave one line of the box's text; at least 1. */
  lines: number
  /** The strip's height, its top border included. */
  strip: number
  /** The box's bottom padding while the strip shows: its own plus the strip. */
  paddingBottom: number
  /** The strip's left inset — the box's left border. */
  left: number
  /** The strip's right inset — the box's right border. */
  right: number
  /** The strip's bottom inset — the box's bottom border. */
  bottom: number
  /** The strip's bottom-left radius — the box's, inside its border. */
  radiusLeft: number
  /** The strip's bottom-right radius — the box's, inside its border. */
  radiusRight: number
}

/** A box held for a caption: its height pinned, its bottom padding grown by the strip. */
export interface VoiceCaptionHold {
  geometry: VoiceCaptionGeometry
  /** Give the box back its own padding and scroll, and its height unless a person resized it meanwhile. */
  release: () => void
}

/** The geometry of a live caption that overlays its box's bottom edge without moving any layout. */
export interface VoiceCaptionUtils {
  /** The strip for a measured box: its lines (at most `maxLines`), height, insets and the box's padding. */
  fit: (measure: VoiceCaptionMeasure, maxLines: number) => VoiceCaptionGeometry
  /** The CSS height of the strip's text for a number of lines — exactly that many, so no part of another shows. */
  textHeight: (lines: number) => string
  /**
   * Hold the textarea `box` is (or holds) for a caption: measure it, pin its border-box height, add
   * the strip to its bottom padding and scroll its text up by as much, so nothing typed runs under the
   * strip and its outer size never changes. `null` without a textarea (a one-line input has no room).
   */
  hold: (box: HTMLElement | null | undefined, maxLines: number) => VoiceCaptionHold | null
}
