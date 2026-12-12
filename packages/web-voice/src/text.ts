import type { VoiceTextHelper } from './text/types.js'

export const createVoiceTextHelper = (): VoiceTextHelper => {
  const clamp = (position: number | undefined, fallback: number, length: number): number =>
    Math.max(0, Math.min(length, Number.isFinite(position) ? Math.floor(position as number) : fallback))

  /** The first `room` UTF-16 units of `text`, never ending in half a surrogate pair. */
  const cut = (text: string, room: number): string => {
    const head = text.slice(0, Math.max(0, room))
    const last = head.charCodeAt(head.length - 1)

    return last >= 0xd800 && last <= 0xdbff ? head.slice(0, -1) : head
  }

  const merge: VoiceTextHelper['merge'] = (value, text, options = {}) => {
    const current = value ?? ''
    const first = clamp(options.start, current.length, current.length)
    const second = clamp(options.end, first, current.length)
    const [from, to] = first <= second ? [first, second] : [second, first]
    const clean = (text ?? '').trim()
    if (clean === '') {
      return { value: current, caret: to, truncated: false }
    }

    const before = current.slice(0, from)
    const after = current.slice(to)
    const lead = before !== '' && !/\s$/.test(before) ? ' ' : ''
    const trail = after !== '' && !/^\s/.test(after) ? ' ' : ''
    let inserted = `${lead}${clean}${trail}`
    let truncated = false
    if (options.maxLength != null) {
      const room = options.maxLength - before.length - after.length
      if (inserted.length > room) {
        inserted = cut(inserted, room)
        truncated = true
      }
    }

    return {
      value: `${before}${inserted}${after}`,
      caret: before.length + Math.min(inserted.length, lead.length + clean.length),
      truncated,
    }
  }

  return { merge }
}

export const voiceTextHelper = createVoiceTextHelper()
