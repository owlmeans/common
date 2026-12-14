import { useRef, useState } from 'react'
import type { FC } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { useClientFormContext, useFormError, useFormI18n } from '@owlmeans/web-panel'
import { Input } from '../@/components/ui/input.js'
import { Textarea } from '../@/components/ui/textarea.js'
import { cn } from '../@/lib/utils.js'
import { voiceTextHelper } from '../text.js'
import type { VoiceTextInputProps } from '../types.js'
import { VoiceButton } from './button.js'
import { VoiceLiveCaption } from './caption.js'
import { VOICE_FIELD_FLOATING_CAPTION } from './consts.local.js'
import type { VoiceFieldProps, VoiceFieldSelection } from './types.local.js'

const VoiceField: FC<VoiceFieldProps> = ({
  name, field, error, label, placeholder, hint, type, autoComplete, voice, multiline, rows, maxLength,
}) => {
  const message = useFormError(name, error)
  const { loader } = useClientFormContext()
  const busy = loader != null && loader.opened === true
  const element = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  const selection = useRef<VoiceFieldSelection | null>(null)
  const value = typeof field.value === 'string' ? field.value : field.value == null ? '' : String(field.value)
  // The transcript arrives after an upload: it goes into the value of that moment, not of the press.
  const latest = useRef(value)
  latest.current = value
  // The live text, over the box's bottom edge while a live dictation runs.
  const [caption, setCaption] = useState<string | null>(null)
  const frame = useRef<HTMLDivElement | null>(null)

  const interim = (text: string, active: boolean): void => {
    setCaption(active ? text : null)
    voice.onInterim?.(text, active)
  }

  const remember = (): void => {
    const node = element.current
    if (node?.selectionStart != null) {
      selection.current = { start: node.selectionStart, end: node.selectionEnd ?? node.selectionStart }
    }
  }

  const insert = (text: string): void => {
    const merged = voiceTextHelper.merge(latest.current, text, { ...(selection.current ?? {}), maxLength })
    latest.current = merged.value
    field.onChange(merged.value)
    selection.current = { start: merged.caret, end: merged.caret }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        const node = element.current
        if (node == null) {
          return
        }
        node.focus()
        try {
          node.setSelectionRange(merged.caret, merged.caret)
        } catch {
          // An input type without a selection (email, number) keeps the browser's caret.
        }
      })
    }
  }

  const shared = {
    id: name,
    name: field.name,
    value,
    placeholder,
    maxLength,
    readOnly: busy,
    'aria-disabled': busy || undefined,
    'aria-invalid': error != null,
    onChange: field.onChange,
    onSelect: remember,
    onBlur: () => { remember(); field.onBlur() },
  }

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label != null && (
        <label htmlFor={name} className="flex items-center gap-2 text-sm leading-none font-medium select-none">{label}</label>
      )}
      <div className={cn('flex w-full gap-2', multiline ? 'items-end' : 'items-center')}>
        <div ref={frame} className="relative min-w-0 flex-1">
          {multiline
            ? <Textarea {...shared} rows={rows} ref={node => { field.ref(node); element.current = node }} />
            : <Input
              {...shared}
              type={type ?? 'text'}
              autoComplete={autoComplete}
              ref={node => { field.ref(node); element.current = node }}
            />}
          {caption != null && (
            <VoiceLiveCaption
              text={caption}
              // A textarea makes room inside its bottom edge; a one-line input has none, so the strip
              // floats under it, over what follows — the layout never shifts either way.
              {...(multiline ? { box: frame } : { lines: 1, className: VOICE_FIELD_FLOATING_CAPTION })}
              {...(voice['data-testid'] != null ? { 'data-testid': `${voice['data-testid']}-caption` } : {})}
            />
          )}
        </div>
        <VoiceButton {...voice} disabled={busy || voice.disabled === true} onText={insert} onInterim={interim} />
      </div>
      {(message != null || hint != null) && (
        <p className={message != null ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{message ?? hint}</p>
      )}
    </div>
  )
}

/**
 * A web-panel form field (`TextInput`'s props, the same label, placeholder and hint resolution) with
 * a dictation button: recognized text replaces the selection or goes in at the caret, else at the
 * end, and the caret lands after it. `multiline` renders a textarea. In live mode the text recognized
 * so far shows over the box's bottom edge (`VoiceLiveCaption`, test id `<button test id>-caption`)
 * until the final text is inserted — inside a textarea's reserved bottom strip, floating under a
 * one-line input; the layout never shifts.
 */
export const VoiceTextInput: FC<VoiceTextInputProps> = ({
  name, label, placeholder, hint, type, def, disableAutocomplete, voice, multiline = false, rows, maxLength,
}) => {
  const { control } = useFormContext()
  const t = useFormI18n()
  const resolve = (option: string | boolean | undefined, suffix: string): string | undefined =>
    option === true ? t(`${name}.${suffix}`) : typeof option === 'string' ? option : undefined

  return (
    <Controller control={control} name={name} defaultValue={def} render={({ field, fieldState }) => (
      <VoiceField
        name={name}
        field={field}
        error={fieldState.error}
        label={resolve(label, 'label')}
        placeholder={resolve(placeholder, 'placeholder')}
        hint={resolve(hint, 'hint')}
        type={type}
        autoComplete={disableAutocomplete === true ? 'off' : 'on'}
        voice={voice}
        multiline={multiline}
        rows={rows}
        maxLength={maxLength}
      />
    )} />
  )
}
