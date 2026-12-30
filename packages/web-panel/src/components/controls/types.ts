import type { ComponentProps, ReactNode } from 'react'

/** What an action's `run` says about itself while it works. */
export interface ActionReport {
  /** How far it is, 0–100 — `undefined` when nobody can tell — and what it is doing right now. */
  (progress: number | undefined, label?: string): void
}

/** What every part that shows a running action reads. */
export interface ActionState {
  /** The action is running. */
  pending: boolean
  /** 0–100 while the action reports how far it is; absent when nobody can tell. */
  progress?: number
  /** What the action is doing right now, as it reported it. */
  label?: string
}

/** `useAction()` — one server action of a screen. */
export interface ActionControl<Input = void> extends ActionState {
  /** What could not be done, until the next run or `reset()`. */
  error?: string
  /**
   * Run it. Answers `true` once it succeeded and `false` when it failed, was refused by its own
   * check, or is running already: a second press never starts a second run. It never rejects, so it is
   * `ConfirmDialog`'s `onConfirm` as it stands.
   */
  run: (input: Input) => Promise<boolean>
  /** Report from outside the work itself (an upload's own progress event). */
  report: ActionReport
  /** Forget the last failure. */
  reset: () => void
}

/** The work of an action: calls the server, writes the answer where the screen shows it. */
export interface ActionWork<Input, Result> {
  (input: Input, report: ActionReport): Promise<Result>
}

/**
 * What the person is told. Both ends are REQUIRED: an action that ends without a word looks like one
 * that never ran. `false` says nothing on purpose — the result itself is what the person sees next.
 */
export interface ActionOptions<Input, Result> {
  /** The toast of a success: the words, or what they are for this result. */
  success: string | false | { (result: Result, input: Input): string | false }
  /**
   * What could not be done, in one sentence for a person — never the error's own text: the words, or
   * a function that phrases the error (a generated app's `errorPhrase(error, 'Could not …')`). Shown
   * as a toast and kept in `error`.
   */
  failure: string | { (error: unknown, input: Input): string }
  /** `false`: the failure is only kept in `error` (the form shows it itself). Default `true`. */
  toastFailure?: boolean
}

/** How a running action is drawn on its button: a spinner beside the words, or a bar along its foot. */
export type ActionIndicator = 'spinner' | 'bar'

/**
 * `primary`, `outline`, `ghost` and `destructive` are the panel's own buttons; `plain` brings no look
 * at all — `className` carries the application's (`pill-primary`).
 */
export type ActionButtonVariant = 'primary' | 'outline' | 'ghost' | 'destructive' | 'plain'

export interface ActionButtonProps extends ComponentProps<'button'> {
  /** The action this button starts: what `useAction()` answered. */
  action?: ActionState
  /** Without an `action`: the button is running. */
  pending?: boolean
  /** Without an `action`: how far it is, 0–100. */
  progress?: number
  /** Said in place of the button's words while it runs: "Saving…". Default: the button's own words. */
  busyLabel?: ReactNode
  /** Default `spinner`. */
  indicator?: ActionIndicator
  /** Default `primary`. */
  variant?: ActionButtonVariant
}

export interface ActionProgressProps extends Omit<ComponentProps<'div'>, 'children'> {
  /** The action it shows; without one it always shows. */
  action?: ActionState
  /** 0–100; absent: a bar that keeps moving. */
  progress?: number
  /** What is going on: "Reading your file…". Default: the lib-tier "Working…". */
  label?: ReactNode
  /** Shown instead while the action does not run: the button that starts it. */
  children?: ReactNode
}

export interface FormLockProps extends ComponentProps<'div'> {
  /** The action that holds the form. */
  action?: ActionState
  /** Without an `action`: the form is held. */
  locked?: boolean
  /** Without an `action`: how far it is, 0–100. */
  progress?: number
  /** What the person waits for: "Saving…". Default: what the action reported, else "Working…". */
  label?: ReactNode
}

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'size'> {
  /** What a press answers, beside the native `onChange`. */
  onCheckedChange?: (checked: boolean) => void
}

export interface CheckboxFieldProps extends CheckboxProps {
  /** The words beside the box; the whole line is the target. However long, the box keeps its size. */
  label: ReactNode
  /** One muted line under the words. */
  hint?: ReactNode
}

export interface FieldProps extends Omit<ComponentProps<'div'>, 'children'> {
  label: ReactNode
  /** One muted line under the control. */
  hint?: ReactNode
  /** What is wrong with the value; announced, in the destructive tone. */
  error?: ReactNode
  /** Marks the label with an asterisk; the control's own `required` is the caller's. */
  required?: boolean
  /** The control: an input, a text area, a select. */
  children: ReactNode
}

export interface FieldGroupProps extends ComponentProps<'fieldset'> {
  /** What the controls inside are about: "Contact details". */
  legend: ReactNode
  hint?: ReactNode
}
