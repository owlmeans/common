import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, FC } from 'react'
import { cn } from '../@/lib/utils.js'
import { VOICE_LIVE_CAPTION_LINES, VOICE_LIVE_CAPTION_TEST_ID } from '../consts.js'
import { useVoiceI18n } from '../hooks.js'
import type { VoiceLiveCaptionProps } from '../types.js'
import { voiceCaptionUtils } from '../utils/caption.js'
import type { VoiceCaptionGeometry } from '../utils/caption/types.js'

/**
 * The text of a live dictation while the person speaks: a strip over the bottom edge of its box,
 * inside the border (rounded like the box's bottom corners), muted, at most `lines` lines with the
 * newest words in view, announced politely and never in the way of a pointer. With `box` the box
 * keeps its outer size and grows its bottom padding by the strip, so nothing typed runs under it and
 * the layout never shifts. Empty, it says it listens (`data-empty`).
 */
export const VoiceLiveCaption: FC<VoiceLiveCaptionProps> = ({
  text, box, lines = VOICE_LIVE_CAPTION_LINES, className, placeholder, 'data-testid': testId = VOICE_LIVE_CAPTION_TEST_ID,
}) => {
  const strings = useVoiceI18n()
  const words = useRef<HTMLDivElement | null>(null)
  const [geometry, setGeometry] = useState<VoiceCaptionGeometry | null>(null)
  const empty = text.trim() === ''
  const shown = geometry?.lines ?? lines

  // Before the first paint: the box makes room for the strip without changing its size.
  useLayoutEffect(() => {
    const held = voiceCaptionUtils.hold(box?.current, lines)
    setGeometry(held?.geometry ?? null)

    return () => { held?.release() }
  }, [box, lines])

  // The newest words in view: the text is clipped to whole lines and kept scrolled to its end.
  useEffect(() => {
    const node = words.current
    if (node != null) {
      node.scrollTop = node.scrollHeight
    }
  }, [text, shown])

  // Measured: exactly the strip the box reserved, inside its border and corners. Otherwise sized by its text.
  const style: CSSProperties | undefined = geometry == null
    ? undefined
    : {
      height: geometry.strip,
      left: geometry.left,
      right: geometry.right,
      bottom: geometry.bottom,
      borderBottomLeftRadius: geometry.radiusLeft,
      borderBottomRightRadius: geometry.radiusRight,
    }

  return (
    <div
      aria-live="polite"
      aria-label={strings.text('live.label')}
      data-testid={testId}
      data-empty={empty}
      data-lines={shown}
      style={style}
      className={cn(
        'pointer-events-none absolute inset-x-px bottom-px rounded-b-[calc(var(--radius-md)-1px)]',
        'border-t border-border bg-muted/90 px-3 py-0.5 text-sm leading-5 break-words text-muted-foreground',
        empty && 'italic',
        className,
      )}
    >
      <div ref={words} className="overflow-hidden" style={{ maxHeight: voiceCaptionUtils.textHeight(shown) }}>
        {empty ? placeholder ?? strings.text('live.listening') : text}
      </div>
    </div>
  )
}
