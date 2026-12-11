import {
  VOICE_CAPTION_BORDER_PX, VOICE_CAPTION_LINE_REM, VOICE_CAPTION_NORMAL_LINE, VOICE_CAPTION_PADDING_REM, VOICE_CAPTION_ROOT_PX,
} from './caption/consts.js'
import type { VoiceCaptionMeasure, VoiceCaptionUtils } from './caption/types.js'

export const createVoiceCaptionUtils = (): VoiceCaptionUtils => {
  const linesOf = (lines: number): number => Math.max(1, Math.floor(Number.isFinite(lines) ? lines : 1))

  const px = (value: string): number => {
    const parsed = parseFloat(value)

    return Number.isFinite(parsed) ? parsed : 0
  }

  const fit: VoiceCaptionUtils['fit'] = (measure, maxLines) => {
    const stripOf = (lines: number): number =>
      (lines * VOICE_CAPTION_LINE_REM + VOICE_CAPTION_PADDING_REM) * measure.rem + VOICE_CAPTION_BORDER_PX
    const room = measure.height - measure.borderTop - measure.borderBottom - measure.paddingTop - measure.paddingBottom
    let lines = linesOf(maxLines)
    while (lines > 1 && room - stripOf(lines) < measure.lineHeight) {
      lines -= 1
    }
    const strip = stripOf(lines)
    const inner = (radius: number, border: number): number => Math.max(0, radius - Math.max(border, measure.borderBottom))

    return {
      lines,
      strip,
      paddingBottom: measure.paddingBottom + strip,
      left: measure.borderLeft,
      right: measure.borderRight,
      bottom: measure.borderBottom,
      radiusLeft: inner(measure.radiusLeft, measure.borderLeft),
      radiusRight: inner(measure.radiusRight, measure.borderRight),
    }
  }

  const textHeight: VoiceCaptionUtils['textHeight'] = lines => `${linesOf(lines) * VOICE_CAPTION_LINE_REM}rem`

  const hold: VoiceCaptionUtils['hold'] = (box, maxLines) => {
    const node = box == null ? null : box.tagName === 'TEXTAREA' ? box : box.querySelector('textarea')
    if (node == null || typeof getComputedStyle !== 'function') {
      return null
    }
    const style = getComputedStyle(node)
    const fontSize = px(style.fontSize)
    // `height` resolves to the used border-box height (box-sizing: border-box), untouched by transforms.
    const measure: VoiceCaptionMeasure = {
      height: px(style.height),
      paddingTop: px(style.paddingTop),
      paddingBottom: px(style.paddingBottom),
      borderTop: px(style.borderTopWidth),
      borderBottom: px(style.borderBottomWidth),
      borderLeft: px(style.borderLeftWidth),
      borderRight: px(style.borderRightWidth),
      radiusLeft: px(style.borderBottomLeftRadius),
      radiusRight: px(style.borderBottomRightRadius),
      lineHeight: style.lineHeight === 'normal' ? fontSize * VOICE_CAPTION_NORMAL_LINE : px(style.lineHeight),
      rem: px(getComputedStyle(node.ownerDocument.documentElement).fontSize) || VOICE_CAPTION_ROOT_PX,
    }
    if (measure.height <= 0) {
      return null
    }
    const geometry = fit(measure, maxLines)
    const before = { height: node.style.height, paddingBottom: node.style.paddingBottom }
    const pinned = `${measure.height}px`
    node.style.height = pinned
    node.style.paddingBottom = `${geometry.paddingBottom}px`
    // The text in view at the bottom stays in view above the strip; a box without overflow cannot scroll.
    node.scrollTop += geometry.strip

    return {
      geometry,
      release: () => {
        if (node.style.height === pinned) {
          node.style.height = before.height
        }
        node.style.paddingBottom = before.paddingBottom
        node.scrollTop = Math.max(0, node.scrollTop - geometry.strip)
      },
    }
  }

  return { fit, textHeight, hold }
}

export const voiceCaptionUtils = createVoiceCaptionUtils()
