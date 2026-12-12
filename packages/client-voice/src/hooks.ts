import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { createVoiceDictation } from './dictation.js'
import type { VoiceDictationOptions, VoiceDictationResult } from './dictation/types.js'

/**
 * The dictation state machine of one control (`createVoiceDictation`) as a hook: the snapshot
 * (`state`, `elapsedMs`, `level`, `failure`) and the controls. The latest options are used on every
 * render; whatever runs is cancelled on unmount.
 */
export const useVoiceDictation = (options: VoiceDictationOptions): VoiceDictationResult => {
  const [dictation] = useState(() => createVoiceDictation(options))
  dictation.configure(options)

  useEffect(() => () => { dictation.dispose() }, [dictation])

  const snapshot = useSyncExternalStore(dictation.subscribe, dictation.state, dictation.state)

  return useMemo<VoiceDictationResult>(() => ({
    ...snapshot, start: dictation.start, stop: dictation.stop, toggle: dictation.toggle, cancel: dictation.cancel,
  }), [snapshot, dictation])
}
