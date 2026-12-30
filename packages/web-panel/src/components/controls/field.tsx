import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import type { FieldGroupProps, FieldProps } from './types.js'

/**
 * One field of a form: its label over the control, a hint and what is wrong with the value under it.
 * The control stands inside the label, so it needs no id to carry the label's name.
 */
export const Field: FC<FieldProps> = ({ label, hint, error, required = false, className, children, ...props }) =>
  <div data-slot="field" {...props} className={cn('flex min-w-0 flex-col gap-1.5', className)}>
    <label className="flex min-w-0 flex-col gap-1.5 text-sm leading-5 font-medium">
      <span>{label}{required && <span aria-hidden="true" className="text-destructive"> *</span>}</span>
      {children}
    </label>
    {hint != null && <p className="m-0 text-sm text-muted-foreground">{hint}</p>}
    {error != null && error !== '' && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
  </div>

/** Fields that belong together, under the words that say what they are about. */
export const FieldGroup: FC<FieldGroupProps> = ({ legend, hint, className, children, ...props }) =>
  <fieldset data-slot="field-group" {...props} className={cn('m-0 flex min-w-0 flex-col gap-3 rounded-lg border border-border p-4', className)}>
    <legend className="px-1 text-sm font-semibold">{legend}</legend>
    {hint != null && <p className="m-0 text-sm text-muted-foreground">{hint}</p>}
    {children}
  </fieldset>
