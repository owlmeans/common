import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { voiceCaptionUtils } from '../src/utils/caption.js'
import type { VoiceCaptionMeasure } from '../src/utils/caption/types.js'

const source = (file: string): string => readFileSync(join(import.meta.dir, '../src', file), 'utf8')

/** A shadcn textarea: 1px border, py-2, rounded-lg, text-base, in a document with a 16px root. */
const box = (overrides: Partial<VoiceCaptionMeasure> = {}): VoiceCaptionMeasure => ({
  height: 128, paddingTop: 8, paddingBottom: 8, borderTop: 1, borderBottom: 1, borderLeft: 1, borderRight: 1,
  radiusLeft: 8, radiusRight: 8, lineHeight: 24, rem: 16, ...overrides,
})

/**
 * The live caption overlays its box's bottom edge: the strip sits inside the border, the box keeps
 * its outer size and reserves the strip in its bottom padding — the layout never shifts.
 */
describe('@owlmeans/web-voice — the live caption over the box', () => {
  test('a tall box gets the two-line strip inside its border, rounded like its corners, and pads for it', () => {
    // 2 × 1.25rem + 0.25rem padding = 44px, plus the 1px top border.
    expect(voiceCaptionUtils.fit(box(), 2)).toEqual({
      lines: 2, strip: 45, paddingBottom: 53, left: 1, right: 1, bottom: 1, radiusLeft: 7, radiusRight: 7,
    })
  })

  test('a box too short for two lines and one line of its text gets one line — never none', () => {
    // 64 − 2 − 16 = 46px of text room: 46 − 45 < 20, 46 − 25 ≥ 20.
    expect(voiceCaptionUtils.fit(box({ height: 64, lineHeight: 20 }), 2)).toMatchObject({ lines: 1, strip: 25, paddingBottom: 33 })
    // Even where one line leaves no room for the box's text the strip keeps its one line.
    expect(voiceCaptionUtils.fit(box({ height: 40 }), 2)).toMatchObject({ lines: 1, strip: 25 })
  })

  test('the line count is the caller\'s ceiling: one for a small console box, three where they fit', () => {
    expect(voiceCaptionUtils.fit(box(), 1)).toMatchObject({ lines: 1, strip: 25 })
    expect(voiceCaptionUtils.fit(box({ height: 300 }), 3)).toMatchObject({ lines: 3, strip: 65 })
    expect(voiceCaptionUtils.fit(box(), 0)).toMatchObject({ lines: 1 })
    expect(voiceCaptionUtils.fit(box(), 2.7)).toMatchObject({ lines: 2 })
  })

  test('the strip follows the root font size, the box\'s borders and its square corners', () => {
    expect(voiceCaptionUtils.fit(box({ rem: 20 }), 2)).toMatchObject({ strip: 56 })
    expect(voiceCaptionUtils.fit(box({ borderLeft: 2, borderRight: 2, borderBottom: 2, radiusLeft: 0, radiusRight: 1 }), 2))
      .toMatchObject({ left: 2, right: 2, bottom: 2, radiusLeft: 0, radiusRight: 0 })
  })

  test('the strip\'s text is clipped to whole lines, so no part of an older one shows above the newest', () => {
    expect(voiceCaptionUtils.textHeight(2)).toBe('2.5rem')
    expect(voiceCaptionUtils.textHeight(1)).toBe('1.25rem')
    expect(voiceCaptionUtils.textHeight(0)).toBe('1.25rem')
  })

  test('only a textarea is held: no box, or one without a textarea, keeps its layout untouched', () => {
    expect(voiceCaptionUtils.hold(null, 2)).toBeNull()
    expect(voiceCaptionUtils.hold(undefined, 2)).toBeNull()
  })

  test('the caption is a pointer-transparent polite overlay in theme tokens; the field puts it inside the box\'s wrapper', () => {
    const caption = source('components/caption.tsx')
    expect(caption).toContain('aria-live="polite"')
    expect(caption).toContain('pointer-events-none absolute inset-x-px bottom-px')
    expect(caption).toContain('border-t border-border bg-muted/90')
    expect(caption).not.toMatch(/#[0-9a-f]{3,8}\b|oklch\(|rgb\(/i)
    const field = source('components/text-input.tsx')
    expect(field).toContain('<div ref={frame} className="relative min-w-0 flex-1">')
    expect(field).toContain("{...(multiline ? { box: frame } : { lines: 1, className: VOICE_FIELD_FLOATING_CAPTION })}")
  })
})

/** Esc belongs to the running dictation: a dialog around its box must not close with it. */
describe('@owlmeans/web-voice — Esc during a dictation', () => {
  test('is taken on the window\'s capture phase and stopped there, ahead of a dialog\'s dismiss', () => {
    const button = source('components/button.tsx')
    expect(button).toContain("window.addEventListener('keydown', escape, true)")
    expect(button).toContain("window.removeEventListener('keydown', escape, true)")
    expect(button).toMatch(/event\.preventDefault\(\)\s+event\.stopPropagation\(\)\s+dictation\.cancel\(\)/)
  })
})
