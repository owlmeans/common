import type { FC } from 'react'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { useNetworkCause, useNetworkStatus } from '@owlmeans/client'
import { useI18nLib } from '@owlmeans/client-i18n'
import { NETWORK_NOTICE_MIN_MS, NETWORK_NOTICE_TOAST_ID } from './consts.local.js'

/**
 * The non-blocking "connection looks unstable" notice — opt in per app with `cfg.http.notice`.
 *
 * It renders nothing itself: while `useNetworkStatus()` reports `'unstable'` it keeps ONE sonner
 * warning toast up, with no auto-dismissal, through the `Toaster` the layout mounts. Its words follow
 * `useNetworkCause()`: `retrying` (calls are being repeated), `failed` (an action lost its connection
 * and was NOT repeated — it may not have gone through), `waiting` (a poll was skipped, or the browser
 * is offline). Once the state leaves `'unstable'` —
 * `'online'` because an answer came, or `'lost'` because the reload dialog takes over — the toast
 * is dismissed, but never sooner than `NETWORK_NOTICE_MIN_MS` after it first appeared, so a blip
 * that heals at once reads as a notice rather than a flash.
 *
 * Mounted once, above the router (`PanelApp` does), so a navigation never tears it down.
 */
export const NetworkStatusNotice: FC = () => {
  const status = useNetworkStatus()
  const cause = useNetworkCause() ?? 'waiting'
  const t = useI18nLib('network', 'notice')
  const shownAt = useRef<number | null>(null)

  useEffect(() => {
    if (status === 'unstable') {
      shownAt.current ??= Date.now()
      // The same id updates the toast in place — a second report never stacks a second one.
      toast.warning(<span data-network-notice data-network-cause={cause}>{t(cause)}</span>, {
        id: NETWORK_NOTICE_TOAST_ID, duration: Infinity,
      })
      return
    }
    if (shownAt.current == null) {
      return
    }
    const dismiss = () => {
      shownAt.current = null
      toast.dismiss(NETWORK_NOTICE_TOAST_ID)
    }
    const remaining = shownAt.current + NETWORK_NOTICE_MIN_MS - Date.now()
    if (remaining <= 0) {
      dismiss()
      return
    }
    // A return to `'unstable'` inside the window clears this timer and keeps the same toast.
    const timer = setTimeout(dismiss, remaining)
    return () => clearTimeout(timer)
  }, [status, cause, t])

  useEffect(() => () => {
    if (shownAt.current != null) {
      toast.dismiss(NETWORK_NOTICE_TOAST_ID)
    }
  }, [])

  return null
}
