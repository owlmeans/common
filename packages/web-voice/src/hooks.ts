import { useMemo } from 'react'
import { useLanguage } from '@owlmeans/client-i18n'
import { makeVoiceText } from './strings.js'
import type { VoiceText } from './types.js'

/**
 * The parts' strings in the current language (`makeVoiceText`): a language switch re-renders them;
 * without an i18n instance they are English.
 */
export const useVoiceI18n = (): VoiceText => {
  const [lng] = useLanguage()

  return useMemo(() => makeVoiceText(lng), [lng])
}
