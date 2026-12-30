import { useCallback } from 'react'
import type { ChangeEvent, FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import { CHECK_BOX, CHECK_LINE } from './consts.local.js'
import type { CheckboxFieldProps, CheckboxProps } from './types.js'

const useChecked = (
  onChange: CheckboxProps['onChange'], onCheckedChange: CheckboxProps['onCheckedChange'],
) => useCallback((event: ChangeEvent<HTMLInputElement>) => {
  onChange?.(event)
  onCheckedChange?.(event.target.checked)
}, [onChange, onCheckedChange])

/**
 * The checkbox: a native control of ONE size, 16px, whatever stands beside it — text never squeezes
 * it. With words beside it use `CheckboxField`, whose whole line is the target.
 */
export const Checkbox: FC<CheckboxProps> = ({ className, onChange, onCheckedChange, ...props }) =>
  <input {...props} type="checkbox" data-slot="checkbox" onChange={useChecked(onChange, onCheckedChange)} className={cn(CHECK_BOX, className)} />

/** One radio button of a group (same `name`), the size of a checkbox. */
export const Radio: FC<CheckboxProps> = ({ className, onChange, onCheckedChange, ...props }) =>
  <input {...props} type="radio" data-slot="radio" onChange={useChecked(onChange, onCheckedChange)} className={cn(CHECK_BOX, className)} />

const lineOf = (Control: FC<CheckboxProps>): FC<CheckboxFieldProps> => ({ label, hint, className, ...props }) =>
  <label data-slot="check-field" className={cn(CHECK_LINE, className)}>
    <Control {...props} className="mt-0.5" />
    <span className="flex min-w-0 flex-col gap-0.5 leading-5 [overflow-wrap:anywhere]">
      <span>{label}</span>
      {hint != null && <span className="text-muted-foreground">{hint}</span>}
    </span>
  </label>

/** A checkbox with the words that say what it switches; the words wrap beside the box. */
export const CheckboxField: FC<CheckboxFieldProps> = lineOf(Checkbox)

/** One choice of a radio group with its words. */
export const RadioField: FC<CheckboxFieldProps> = lineOf(Radio)
