import { useEffect, useState } from 'react'
import type { FC } from 'react'
import { LoaderCircle, Mic, Square } from 'lucide-react'
import { toast } from 'sonner'
import { useVoiceDictation, VoiceDictationState } from '@owlmeans/client-voice'
import type { VoiceFailure } from '@owlmeans/client-voice'
import type { VoiceTranscript } from '@owlmeans/common-voice'
import { VOICE_LIMITS } from '@owlmeans/common-voice'
import { Button } from '../@/components/ui/button.js'
import { cn } from '../@/lib/utils.js'
import { VOICE_BUTTON_TEST_ID } from '../consts.js'
import { useVoiceI18n } from '../hooks.js'
import { makeBrowserVoiceRecorder } from '../recorder.js'
import type { VoiceButtonProps } from '../types.js'

/**
 * The dictation button: a press starts recording (after `admit` and the microphone), a second press
 * stops and transcribes, Esc cancels. Idle shows a microphone; recording a stop square, the elapsed
 * time and a ring that follows the input level; transcribing a spinner. The state is on `data-state`
 * and `aria-pressed`, the labels come from the packaged eight-language bundle and an `aria-live` line
 * announces what happens. A failure `onError` does not handle (`true`) becomes a toast.
 */
export const VoiceButton: FC<VoiceButtonProps> = ({
  client, recorder: given, maxSeconds = VOICE_LIMITS.maxSeconds, scope, language, admit, transcribe, onText, onError,
  disabled = false, size = 'icon', className, 'data-testid': testId = VOICE_BUTTON_TEST_ID,
}) => {
  const strings = useVoiceI18n()
  // Building the browser recorder touches no device: the microphone is asked for on the first press.
  const [own] = useState(() => makeBrowserVoiceRecorder())
  const [announcement, setAnnouncement] = useState('')
  const max = strings.duration(maxSeconds * 1000)

  const handleText = (text: string, transcript: VoiceTranscript): void => {
    setAnnouncement(strings.text('status.inserted'))
    onText(text, transcript)
  }

  const handleError = (failure: VoiceFailure): void => {
    const message = strings.text(`failure.${failure.kind}`, { max })
    setAnnouncement(message)
    if (onError?.(failure) === true) {
      return
    }
    toast.error(message)
  }

  const dictation = useVoiceDictation({
    client, recorder: given ?? own, maxSeconds, scope, language, admit, transcribe, onText: handleText, onError: handleError,
  })
  const { state, elapsedMs, level } = dictation
  const recording = state === VoiceDictationState.Recording
  const active = state !== VoiceDictationState.Idle

  // Esc cancels from anywhere while a dictation runs — the focus is usually in the field it fills.
  useEffect(() => {
    if (!active) {
      return
    }
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        dictation.cancel()
        setAnnouncement(strings.text('status.cancelled'))
      }
    }
    window.addEventListener('keydown', escape)

    return () => { window.removeEventListener('keydown', escape) }
  }, [active, dictation.cancel, strings])

  const press = (): void => {
    if (disabled && state === VoiceDictationState.Idle) {
      return
    }
    if (state === VoiceDictationState.Idle) {
      setAnnouncement('')
    }
    void dictation.toggle()
  }

  const label = strings.text(
    recording ? 'button.stop'
      : state === VoiceDictationState.Arming ? 'button.arming'
        : state === VoiceDictationState.Transcribing ? 'button.transcribing'
          : 'button.start',
  )
  const status = recording ? strings.text('status.recording', { max })
    : state === VoiceDictationState.Arming ? strings.text('button.arming')
      : state === VoiceDictationState.Transcribing ? strings.text('status.transcribing')
        : announcement
  const inert = (disabled && !active) || state === VoiceDictationState.Transcribing

  return (
    <span className="relative inline-flex shrink-0">
      <Button
        type="button"
        variant={recording ? 'destructive' : 'ghost'}
        size={size}
        data-state={state}
        data-testid={testId}
        aria-pressed={recording}
        aria-disabled={inert || undefined}
        aria-busy={state === VoiceDictationState.Transcribing || undefined}
        aria-label={label}
        title={label}
        onClick={press}
        className={cn('relative', className)}
      >
        {recording && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-md ring-2 ring-destructive/60 transition-transform duration-100"
            style={{ transform: `scale(${1 + level * 0.25})`, opacity: 0.35 + level * 0.65 }}
          />
        )}
        {state === VoiceDictationState.Transcribing || state === VoiceDictationState.Arming
          ? <LoaderCircle aria-hidden="true" className="animate-spin" />
          : recording ? <Square aria-hidden="true" className="fill-current" /> : <Mic aria-hidden="true" />}
        {recording && size === 'sm' && <span aria-hidden="true" className="tabular-nums text-xs">{strings.duration(elapsedMs)}</span>}
        {size === 'sm' && !recording && <span>{label}</span>}
      </Button>
      {/* An icon button keeps its square while recording — the timer rides above it as a badge, so the
          box beside it never changes width. */}
      {recording && size === 'icon' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-destructive px-1.5 text-[10px] leading-4 font-medium tabular-nums text-white shadow-xs dark:bg-destructive/80"
        >
          {strings.duration(elapsedMs)}
        </span>
      )}
      <span aria-live="polite" className="sr-only">{status}</span>
    </span>
  )
}
