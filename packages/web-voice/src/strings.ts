import { DEFAULT_LNG, i18nHelper, LIB_NAMESPACE } from '@owlmeans/i18n'
import { WEB_VOICE_RESOURCE } from './consts.js'
import en from './i18n/en.json' with { type: 'json' }
import type { VoiceText } from './types.js'

/**
 * The parts' strings in `lng` — read from the registry (`lib:web-voice`, an application's overrides
 * included), its base language for a regional tag, then English. Needs no i18n instance: the button
 * renders in any application, mounted with `PanelApp` or not.
 */
export const makeVoiceText = (lng?: string): VoiceText => {
  const locale = lng != null && lng !== '' ? lng : DEFAULT_LNG
  const candidates = [...new Set([locale, locale.split(/[-_]/)[0], DEFAULT_LNG])]
  const bundles = candidates
    .map(candidate => i18nHelper.resolveI18nResource(candidate, WEB_VOICE_RESOURCE, LIB_NAMESPACE))
    .filter((bundle): bundle is Record<string, unknown> => bundle != null)

  const lookup = (bundle: Record<string, unknown>, key: string): string | undefined => {
    const value = key.split('.').reduce<unknown>(
      (node, part) => typeof node === 'object' && node != null ? (node as Record<string, unknown>)[part] : undefined, bundle,
    )

    return typeof value === 'string' && value !== '' ? value : undefined
  }

  const text: VoiceText['text'] = (key, values = {}) => {
    const phrase = bundles.reduce<string | undefined>((found, bundle) => found ?? lookup(bundle, key), undefined)
      ?? lookup(en, key) ?? key

    return Object.entries(values).reduce((result, [name, value]) => result.split(`{${name}}`).join(String(value)), phrase)
  }

  const duration: VoiceText['duration'] = ms => {
    const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000))

    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
  }

  return { text, duration, locale }
}
