import type { ModalStackLayer } from '@owlmeans/client'
import type { RecordDialogMode, RecordDialogProps } from './types.js'

/** A string the dialogs show themselves; the lib-tier `dialog` bundle carries each in eight languages. */
export type DialogTextKey = 'close' | 'cancel' | 'confirm' | 'edit' | 'back' | 'save' | 'working'

/** The dialog bundle in the current language, English for a missing key. */
export interface DialogTranslate {
  (key: DialogTextKey): string
}

/** What a record dialog's content draws under its header. */
export interface RecordSurfaceProps extends Pick<RecordDialogProps, 'busyLabel' | 'progress' | 'error' | 'footer' | 'children'> {
  busy: boolean
  mode: RecordDialogMode
}

/** A request `ModalHost` renders: open while it is on the stack, kept closed through its exit animation. */
export interface ShownModalLayer {
  layer: ModalStackLayer
  /** Stable for the layer's whole life in the host, whatever leaves the list before it. */
  key: number
  open: boolean
}
