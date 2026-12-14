import type { HTMLInputTypeAttribute } from 'react'
import type { ControllerRenderProps, FieldError, FieldValues } from 'react-hook-form'
import type { VoiceButtonProps } from '../types.js'

/** The field body of `VoiceTextInput`, its labels already resolved. */
export interface VoiceFieldProps {
  name: string
  field: ControllerRenderProps<FieldValues, string>
  error?: FieldError
  label?: string
  placeholder?: string
  hint?: string
  type?: HTMLInputTypeAttribute
  autoComplete: 'on' | 'off'
  voice: Omit<VoiceButtonProps, 'onText'>
  multiline: boolean
  rows?: number
  maxLength?: number
}

/** A selection in the field, remembered when the focus leaves it for the button. */
export interface VoiceFieldSelection {
  start: number
  end: number
}
