import type { FC } from 'react'
import type { PanelAppProps } from './types.js'

import { App } from '@owlmeans/client'
import { I18nContext } from '@owlmeans/client-i18n'
import { cn } from '../../@/lib/utils.js'
import { BARE_CHECKS } from '../../@/components/ui/consts.local.js'
import { SocketReloadDialog } from '../socket/reload-dialog.js'
import { NetworkStatusNotice } from '../network/notice.js'
import { NetworkReloadDialog } from '../network/reload-dialog.js'

export const PanelApp: FC<PanelAppProps> = ({ context, provide, children, rootClassName }) => {
  return <div className={cn('min-h-screen bg-background text-foreground', BARE_CHECKS, rootClassName)}>
    <I18nContext config={context.cfg}>
      <App context={context} provide={provide}>
        {children}
        {/*
          A sibling of the Router, exactly like `PanelCookieConsent` — a dialog mounted inside a
          route is torn down on every navigation, which for a modal means it closes itself the
          first time anything moves. Opt-in per app via `cfg.socket.reloadDialog`; the component
          itself stays inert (renders nothing) whenever the flag is off or nothing is `'lost'`.
        */}
        {context.cfg.socket?.reloadDialog === true && <SocketReloadDialog />}
        {/* The same place and the same opt-in shape: `cfg.http.notice`, `cfg.http.reloadDialog`. */}
        {context.cfg.http?.notice === true && <NetworkStatusNotice />}
        {context.cfg.http?.reloadDialog === true && <NetworkReloadDialog />}
      </App>
    </I18nContext>
  </div>
}
