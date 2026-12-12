---
name: modals
description: The modal service stack — the surface an app mounts once, ModalBodyProps bodies, request with response, cancel and error, the toggle signal, and stacked requests.
metadata:
  purposes: dialog
  mentions: context.modal, ModalBodyProps, useSetupModalNavigator, appendModalService, createModalService, ModalService, ModalStackLayer, Toggleable, useToggle, ModalHost
---
<!-- AUTO-GENERATED — do not edit. Regenerate via sync-agent-meta. -->

# @owlmeans/client — Modals

## Modals

`context.modal()` owns a STACK of body components and one surface. The surface is a component the
app mounts once: it links a toggle to the service, reads the stack through `layer()` / `stack`, and
renders a body with the service as a prop. Web apps mount `@owlmeans/web-panel/dialog`'s
`ModalHost`; a surface of your own looks like this:

```tsx
import { useContext, useSetupModalNavigator } from '@owlmeans/client'
import type { ModalBodyProps, Toggleable } from '@owlmeans/client'
import { useEffect, useMemo, useReducer } from 'react'
import type { FC } from 'react'

export const Modal: FC = () => {
  useSetupModalNavigator()                     // lets a body navigate; call it once
  const context = useContext()
  const [, changed] = useReducer((count: number) => count + 1, 0)
  // EVERY call re-renders: the service calls `open()` again whenever the top layer changes.
  const toggle = useMemo<Toggleable>(() => {
    const handle: Toggleable = {
      opened: false,
      set: opened => { handle.opened = opened; changed() },
      open: () => { handle.set(true) },
      close: () => { handle.set(false) },
      toggle: () => { handle.set(!handle.opened) },
    }
    return handle
  }, [])

  useEffect(() => {
    void context.waitForInitialized().then(() => context.modal().link(toggle))
  }, [])

  const Com: FC<ModalBodyProps> | undefined = toggle.opened ? context.modal().layer()?.Com : undefined

  // A dismissal is an answer too, or the request never settles.
  return <Dialog open={Com != null} onOpenChange={opened => { if (!opened) context.modal().cancel() }}>
    {Com != null ? <Com modal={context.modal()} /> : undefined}
  </Dialog>
}
```

This sketch renders only the top layer, so a lower body remounts when it is back in front;
`ModalHost` renders every layer as its own dialog and keeps the lower ones mounted.

A **body is an `FC<ModalBodyProps>`** — it receives the service as an optional `modal` prop, and
that prop is how it answers. Nothing else reaches it, so whatever a body needs travels in the
closure of the component that requested it.

```typescript
const result = await context.modal().request<Answer>(ConfirmBody)   // null when cancelled
```

`request` pushes the body onto the stack and resolves when the body calls `modal.response(value)`,
`modal.cancel()` (which resolves `null`) or `modal.error(e)` (which rejects). Those three answer the
TOP layer: it leaves the stack — by identity, exactly once — before its promise settles.

**The toggle is the surface's only signal.** After every change the service calls `open()` while a
layer remains and `close()` once the stack is empty; the surface re-reads the stack on each call. A
plain `useToggle()` does not re-render on a repeated `open()`, so it shows a lone request but misses
a stacked one — link a toggle whose every call re-renders, as above. A request made before the
surface links is shown as soon as it links.

**Stacking.** A body may request another body: the upper one opens over it, and answering it shows
the lower one again, whose own request stays pending until its body answers. Only the layer in
front can be answered; to replace a dialog rather than stack on it, answer it first and request the
next one from the caller.
