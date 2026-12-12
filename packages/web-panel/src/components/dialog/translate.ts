import { useMemo } from 'react'
import { useLanguage } from '@owlmeans/client-i18n'
import { DEFAULT_LNG, i18nHelper, LIB_NAMESPACE } from '@owlmeans/i18n'
import { DIALOG_I18N_RESOURCE, DIALOG_TEXT_EN } from './consts.local.js'
import type { DialogTranslate } from './types.local.js'

/** The registered `dialog` bundle of a language (its base language for a regional tag), or `null`. */
const bundleOf = (lng: string | undefined): Record<string, unknown> | null => {
  const candidates = lng == null || lng === '' ? [DEFAULT_LNG] : [lng, lng.split(/[-_]/)[0], DEFAULT_LNG]
  for (const candidate of candidates) {
    const bundle = i18nHelper.resolveI18nResource(candidate, DIALOG_I18N_RESOURCE, LIB_NAMESPACE)
    if (bundle != null) {
      return bundle
    }
  }

  return null
}

/**
 * The dialogs' own strings in the current language — safe with no i18n instance at all.
 *
 * It reads the registry (`i18nHelper.resolveI18nResource`, app-tier overrides in the `lib`
 * namespace included) rather than `useI18nLib`, which throws inside render without an instance: a
 * dialog primitive renders in every app, including one mounted without `PanelApp`. The language
 * comes from `useLanguage()`, so a language switch re-renders the label; without an instance it is
 * `undefined` and the strings are English.
 */
export const useDialogTranslate = (): DialogTranslate => {
  const [lng] = useLanguage()

  return useMemo<DialogTranslate>(() => {
    const bundle = bundleOf(lng)

    return key => {
      const value = bundle?.[key]

      return typeof value === 'string' && value !== '' ? value : DIALOG_TEXT_EN[key]
    }
  }, [lng])
}
