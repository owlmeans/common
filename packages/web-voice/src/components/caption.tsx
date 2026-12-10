import { useEffect, useRef } from 'react'
import type { FC } from 'react'
import { cn } from '../@/lib/utils.js'
import { VOICE_LIVE_CAPTION_TEST_ID } from '../consts.js'
import { useVoiceI18n } from '../hooks.js'
import type { VoiceLiveCaptionProps } from '../types.js'

/**
 * The text of a live dictation while the person speaks: muted, at most three lines, scrolled to the
 * newest words, announced politely. Empty, it says it listens (`data-empty`).
 */
export const VoiceLiveCaption: FC<VoiceLiveCaptionProps> = ({
  text, className, placeholder, 'data-testid': testId = VOICE_LIVE_CAPTION_TEST_ID,
}) => {
  const strings = useVoiceI18n()
  const box = useRef<HTMLDivElement | null>(null)
  const empty = text.trim() === ''

  useEffect(() => {
    const node = box.current
    if (node != null) {
      node.scrollTop = node.scrollHeight
    }
  }, [text])

  return (
    <div
      ref={box}
      aria-live="polite"
      aria-label={strings.text('live.label')}
      data-testid={testId}
      data-empty={empty}
      className={cn(
        'max-h-[4.5em] overflow-y-auto text-sm leading-[1.5em] break-words text-muted-foreground',
        empty && 'italic',
        className,
      )}
    >
      {empty ? placeholder ?? strings.text('live.listening') : text}
    </div>
  )
}
