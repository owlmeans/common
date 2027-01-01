import { useMemo } from 'react'
import { useLanguage } from '@owlmeans/client-i18n'
import { DEFAULT_LNG, i18nHelper, LIB_NAMESPACE } from '@owlmeans/i18n'
import { DND_I18N_RESOURCE, DND_TEXT_EN } from './consts.local.js'
import type { DragTranslate } from './types.local.js'

/** The registered `dnd` bundle of a language (its base language for a regional tag), or `null`. */
const bundleOf = (lng: string | undefined): Record<string, unknown> | null => {
  const candidates = lng == null || lng === '' ? [DEFAULT_LNG] : [lng, lng.split(/[-_]/)[0], DEFAULT_LNG]
  for (const candidate of candidates) {
    const bundle = i18nHelper.resolveI18nResource(candidate, DND_I18N_RESOURCE, LIB_NAMESPACE)
    if (bundle != null) {
      return bundle
    }
  }

  return null
}

/** The parts' own strings in the current language — English with no i18n instance at all, as the dialogs' (`useDialogTranslate`). */
export const useDragTranslate = (): DragTranslate => {
  const [lng] = useLanguage()

  return useMemo<DragTranslate>(() => {
    const bundle = bundleOf(lng)

    return (key, item = '') => {
      const value = bundle?.[key]
      const text = typeof value === 'string' && value !== '' ? value : DND_TEXT_EN[key]

      return text.split('{{item}}').join(item)
    }
  }, [lng])
}
