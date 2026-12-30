// shadcn dialog — sourced from shadcn (new-york) 2026-11-29, tuned as owlmeans: dialog v1 — padded
// content capped to the viewport with inner scroll, the close button's centre pinned 28px from the
// top and right edges (32px round, 44px on a small or touch screen), header clear of it, a scrolling
// body slot, a wrapping footer whose buttons are 44px tall on a small or touch screen, and focus
// returned on close to where it was on open (with or without a Trigger).
import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { XIcon } from 'lucide-react'

import { cn } from '../../lib/utils.js'
import { BARE_CHECKS, THIN_SCROLLBAR, TOUCH_BUTTONS } from './consts.local.js'

/**
 * Focus back where it was when the dialog opened. Radix returns it only to a `Trigger`, so a
 * controlled dialog (opened from a row, a menu, a modal request) would leave it on `<body>`. A
 * caller's own handler runs first and may `preventDefault()` to take over.
 */
function useReturnFocus(
  onOpenAutoFocus?: (event: Event) => void, onCloseAutoFocus?: (event: Event) => void
) {
  const returnTo = React.useRef<HTMLElement | null>(null)

  return {
    onOpenAutoFocus: (event: Event) => {
      const active = document.activeElement
      returnTo.current = active instanceof HTMLElement && active !== document.body ? active : null
      onOpenAutoFocus?.(event)
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event)
      const target = returnTo.current
      returnTo.current = null
      if (!event.defaultPrevented && target != null && target.isConnected) {
        event.preventDefault()
        target.focus({ preventScroll: true })
      }
    },
  }
}

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50',
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = 'Close',
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  closeLabel?: string
}) {
  const focus = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus)

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          'bg-background text-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 flex w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] flex-col gap-4 rounded-lg border border-border p-6 shadow-lg duration-200 sm:max-w-lg',
          // Never taller than the viewport: what does not fit scrolls inside the dialog.
          'max-h-[calc(100dvh-2rem)] overflow-x-hidden overflow-y-auto overscroll-contain',
          THIN_SCROLLBAR,
          BARE_CHECKS,
          className
        )}
        {...props}
        {...focus}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            // Its centre pinned 28px from the top and the right edge at every size: a 32px round
            // target with a mouse, 44px on a coarse pointer or below 768px. The header keeps its
            // right side free for it.
            className="ring-offset-background focus-visible:ring-ring hover:bg-accent hover:text-accent-foreground absolute top-7 right-7 inline-flex size-8 translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none max-md:size-11 pointer-coarse:size-11 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon aria-hidden="true" />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex shrink-0 flex-col gap-2 pr-12 text-left', className)}
      {...props}
    />
  )
}

/** The scrolling region between the header and the footer — it shrinks first when space runs out. */
function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        // `px-1 -mx-1`: room for a focused field's ring inside the scroller's clip.
        '-mx-1 min-h-0 flex-auto overflow-y-auto overscroll-contain px-1',
        THIN_SCROLLBAR,
        className
      )}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        'flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end',
        TOUCH_BUTTONS,
        className
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('text-lg leading-tight font-semibold [overflow-wrap:anywhere]', className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  )
}

export {
  useReturnFocus,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
