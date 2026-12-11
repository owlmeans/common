import type { FC } from 'react'
import { useContext, useNetworkRetry, useNetworkStatus } from '@owlmeans/client'
import { useSocketRetry, useSocketStatus } from '@owlmeans/client-socket'
import { useI18nLib } from '@owlmeans/client-i18n'
import {
  AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '../../@/components/ui/alert-dialog.js'
import { Button } from '../../@/components/ui/button.js'
import type { AppConfig, AppContext } from '../../types.js'

/**
 * A global, blocking "can't reach the server" prompt — opt in per app with `cfg.http.reloadDialog`.
 *
 * Mount it once, above the router (`PanelApp` does), like `SocketReloadDialog`. It opens when
 * `useNetworkStatus()` reports `'lost'`: an HTTP call ran out of its transport retries, or polls
 * kept failing past the outage limit.
 *
 * Two exits: "Try again" (`useNetworkRetry()`) re-runs whatever registered for a retry — the
 * dialog stays up with the button busy until the next answer settles it, and offers both buttons
 * again if that one fails too. "Reload page" is the fallback that always works.
 *
 * It stays closed while the socket dialog is up (the socket dialog wins), so the two never stack.
 * Non-dismissible exactly like the socket one: `open` has no `onOpenChange`, and Escape is blocked.
 */
export const NetworkReloadDialog: FC = () => {
  const status = useNetworkStatus()
  const { retry, retrying } = useNetworkRetry()
  const socket = useSocketStatus()
  const { retrying: socketRetrying } = useSocketRetry()
  const context = useContext<AppConfig, AppContext>()
  const t = useI18nLib('network', 'reload')
  // The socket dialog's own open condition — only when the app mounts that dialog at all.
  const socketDialogOpen = context.cfg.socket?.reloadDialog === true
    && (socket === 'lost' || (socketRetrying && socket === 'reconnecting'))
  const open = status === 'lost' && !socketDialogOpen
  // Closing still animates the content out — keep the retry in its busy state until it is gone.
  const busy = retrying || !open

  return <AlertDialog open={open}>
    <AlertDialogContent
      data-network-reload-dialog
      onEscapeKeyDown={event => event.preventDefault()}
    >
      <AlertDialogHeader>
        <AlertDialogTitle>{t('title')}</AlertDialogTitle>
        <AlertDialogDescription>{t('description')}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <Button variant="outline" data-network-reload-action onClick={() => window.location.reload()}>
          {t('action')}
        </Button>
        <AlertDialogAction
          data-network-retry-action
          disabled={busy}
          aria-busy={busy}
          onClick={retry}
        >
          {busy ? t('retrying') : t('retry')}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}
