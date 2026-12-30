import type { ComponentProps, ReactNode } from 'react'
import type * as DialogPrimitive from '@radix-ui/react-dialog'

/**
 * A dialog's width from 640px up: `sm` 28rem, `md` 32rem (the default), `lg` 42rem, `xl` 56rem,
 * `2xl` 64rem, `full` the window less a margin (height too). Below 640px every size is the window
 * width less 1rem on each side.
 */
export type DialogSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full'

/** What a record dialog shows: the record, its form, or the form for a new one. */
export type RecordDialogMode = 'view' | 'edit' | 'create'

export interface DialogContentProps extends ComponentProps<typeof DialogPrimitive.Content> {
  /** The width class — use it instead of an `sm:max-w-*` class. Default `md`. */
  size?: DialogSize
  /** The round close button in the top-right corner. Default `true`. */
  showCloseButton?: boolean
  /** The close button's screen-reader label. Default: the lib-tier `dialog.close` string. */
  closeLabel?: string
}

export interface RecordDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Exposed as `data-mode` on the content. Default `view`. */
  mode?: RecordDialogMode
  title: ReactNode
  description?: ReactNode
  /** Default `lg`. */
  size?: DialogSize
  /**
   * The server is working on the record (a save in flight): a progress line runs under the header, the
   * body and the footer are visibly held, and Escape, an outside click and the close button do nothing.
   */
  busy?: boolean
  /** What the person waits for, under the progress line: "Saving…". */
  busyLabel?: ReactNode
  /** How far it is, 0–100; absent, the line keeps moving. */
  progress?: number
  /** What could not be done, pinned above the footer in view of the button that was pressed. */
  error?: ReactNode
  /** The action row, pinned under the scrolling body. */
  footer?: ReactNode
  children: ReactNode
  className?: string
  testId?: string
}

export interface RecordDialogState<Id = string> {
  open: boolean
  /** The record shown — absent while creating and after `close()`. */
  id?: Id
  mode: RecordDialogMode
}

/** The part of a `RecordDialogControl` that is spread onto `RecordDialog`. */
export interface RecordDialogBinding {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: RecordDialogMode
}

/** `useRecordDialog()` — which record the screen's one record dialog shows, and how. */
export interface RecordDialogControl<Id = string> {
  state: RecordDialogState<Id>
  /** Spread it: `<RecordDialog {...dialog.props} title={…}>`. */
  props: RecordDialogBinding
  /** Show a record — in view mode unless `edit` is asked for. */
  open: (id: Id, mode?: 'view' | 'edit') => void
  /** Show the form for a new record (no id). */
  create: () => void
  /** Switch the open record to its form. */
  edit: () => void
  /** Switch back to the record itself. */
  view: () => void
  /** Close the dialog and forget the record. */
  close: () => void
}

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  confirmLabel: ReactNode
  /** Default: the lib-tier `dialog.cancel` string. */
  cancelLabel?: ReactNode
  /** The confirm button in the destructive tone. */
  destructive?: boolean
  /**
   * The action. The dialog closes when it resolves to `undefined` or a truthy value, and stays open
   * when it resolves to anything else (`false`) or throws — the caller has said why already.
   */
  onConfirm: () => unknown | Promise<unknown>
  children?: ReactNode
  /** On the content; default `confirm-dialog`. */
  testId?: string
}
