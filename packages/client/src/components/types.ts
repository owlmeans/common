import type { InitializedService, LazyService } from '@owlmeans/context'
import type { FC } from 'react'
import type { ClientContext, Navigator } from '../types.js'

export interface Toggleable {
  opened: boolean
  open: () => void
  close: () => void
  set: (opened: boolean) => void
  toggle: () => void
}

export interface ModalService extends InitializedService {
  /**
   * The surface's handle, set by `link`. The service calls `open()` every time the stack changes
   * and still holds a layer, `close()` when it empties — a surface re-reads `layer()` / `stack` on
   * each call (a plain `useToggle` does not re-render on a repeated `open()`).
   */
  toggle: Toggleable
  /** The open requests, bottom first; each layer leaves it exactly once, when it is answered. */
  stack: ModalStackLayer[]
  navigator?: Navigator
  /** The top layer — the one `response`, `cancel` and `error` answer. */
  layer: () => ModalStackLayer | undefined
  /** Binds the surface; a stack that already holds layers is shown at once. */
  link: (toggle: Toggleable) => void
  /** Pushes a body; resolves with its `response`, `null` on `cancel`, rejects on `error`. */
  request: <T>(Com: FC<ModalBodyProps>) => Promise<T | null>
  /** Rejects the top layer's request; the layer below, if any, is shown again. */
  error: (error: Error) => void
  /** Resolves the top layer's request with `value`; the layer below, if any, is shown again. */
  response: <T>(value: T) => void
  /** Resolves the top layer's request with `null`; the layer below, if any, is shown again. */
  cancel: () => void
}

export interface ModalStackLayer {
  Com: FC<ModalBodyProps>
  resolve?: (v: unknown | null) => void,
  reject?: (e: Error) => void
}

export interface ModalBodyProps {
  modal?: ModalService
}

export interface ModalServiceAppend {
  modal: () => ModalService
}

export interface DebugService extends LazyService {
  Debug: FC<ModalBodyProps>
  items: DebugMenuItem[]
  addItem: (item: DebugMenuItem) => void
  erase: (states: string[]) => Promise<void>
  select: (alias: string) => void
  open: () => void
}

export interface DebugMenuItem {
  alias: string
  title: string
  Com?: FC<ModalBodyProps>
  action?: (modal: ModalService, context: ClientContext) => Promise<void | string>
}

export interface DebugServiceAppend {
  debug: () => DebugService | undefined
}
