import type { FC } from 'react'
import { cn } from '../../@/lib/utils.js'
import { DialogContent as DialogContentBase } from '../../@/components/ui/dialog.js'
import { DIALOG_SIZE_CLASSES } from './consts.local.js'
import { useDialogTranslate } from './translate.js'
import type { DialogContentProps } from './types.js'

/**
 * The dialog surface: portal, overlay, the padded content and its round close button.
 *
 * `size` picks the width from 640px up (default `md`); below that it is the window less 1rem on
 * each side, and at every size the height is capped to the viewport with inner scroll — put the
 * part that grows in a `DialogBody` and the header and footer stay in view. The close button is
 * 32px with a mouse and 44px on a coarse pointer or below 768px, its label translated (`closeLabel`
 * overrides it). `className` merges over the defaults, so `className="overflow-hidden p-0"` wins.
 */
export const DialogContent: FC<DialogContentProps> = ({ size = 'md', closeLabel, className, ...props }) => {
  const translate = useDialogTranslate()

  return <DialogContentBase
    data-size={size}
    closeLabel={closeLabel ?? translate('close')}
    className={cn(DIALOG_SIZE_CLASSES[size], className)}
    {...props}
  />
}
