import { describe, expect, test } from 'bun:test'
import { VOICE_RECORDER_TYPES } from '../src/consts.js'
import { voiceMimeHelper } from '../src/mime.js'
import { voiceTextHelper } from '../src/text.js'

describe('@owlmeans/web-voice — voiceMimeHelper', () => {
  test('the first supported type in order; the browser default when none; null without MediaRecorder', () => {
    expect(voiceMimeHelper.pick(() => true)).toBe('audio/webm;codecs=opus')
    expect(voiceMimeHelper.pick(type => type.startsWith('audio/ogg'))).toBe('audio/ogg;codecs=opus')
    expect(voiceMimeHelper.pick(type => type === 'audio/mp4')).toBe('audio/mp4')
    expect(voiceMimeHelper.pick(() => false)).toBe('')
    expect(voiceMimeHelper.pick(type => type === 'audio/webm', ['audio/mp4', 'audio/webm'])).toBe('audio/webm')

    const asked: string[] = []
    voiceMimeHelper.pick(type => { asked.push(type); return false })
    expect(asked).toEqual(VOICE_RECORDER_TYPES.filter(type => type !== ''))

    expect(typeof MediaRecorder).toBe('undefined')
    expect(voiceMimeHelper.pick()).toBeNull()
  })
})

describe('@owlmeans/web-voice — voiceTextHelper.merge', () => {
  test('appends with one separating space, or fills an empty value', () => {
    expect(voiceTextHelper.merge('', '  Hello world ')).toEqual({ value: 'Hello world', caret: 11, truncated: false })
    expect(voiceTextHelper.merge('Note:', 'buy milk')).toEqual({ value: 'Note: buy milk', caret: 14, truncated: false })
    expect(voiceTextHelper.merge('Note: ', 'buy milk')).toEqual({ value: 'Note: buy milk', caret: 14, truncated: false })
  })

  test('inserts at the caret and replaces a selection, spacing both sides', () => {
    expect(voiceTextHelper.merge('one three', 'two', { start: 3 })).toEqual({ value: 'one two three', caret: 7, truncated: false })
    expect(voiceTextHelper.merge('onethree', 'two', { start: 3 })).toEqual({ value: 'one two three', caret: 7, truncated: false })
    expect(voiceTextHelper.merge('one XX three', 'two', { start: 4, end: 6 })).toEqual({ value: 'one two three', caret: 7, truncated: false })
    expect(voiceTextHelper.merge('one XX three', 'two', { start: 6, end: 4 })).toEqual({ value: 'one two three', caret: 7, truncated: false })
    expect(voiceTextHelper.merge('tail', 'Head', { start: 0 })).toEqual({ value: 'Head tail', caret: 4, truncated: false })
    expect(voiceTextHelper.merge('abc', 'x', { start: 99 })).toEqual({ value: 'abc x', caret: 5, truncated: false })
  })

  test('an empty transcript changes nothing; maxLength cuts the insertion, never a surrogate pair in half', () => {
    expect(voiceTextHelper.merge('keep', '   ', { start: 2 })).toEqual({ value: 'keep', caret: 2, truncated: false })
    expect(voiceTextHelper.merge('12345', 'abcdef', { maxLength: 9 })).toEqual({ value: '12345 abc', caret: 9, truncated: true })
    expect(voiceTextHelper.merge('12345', 'ab', { maxLength: 8 })).toEqual({ value: '12345 ab', caret: 8, truncated: false })
    expect(voiceTextHelper.merge('a', '😀😀', { maxLength: 4 })).toEqual({ value: 'a 😀', caret: 4, truncated: true })
    expect(voiceTextHelper.merge('a', '😀😀', { maxLength: 3 })).toEqual({ value: 'a ', caret: 2, truncated: true })
    expect(voiceTextHelper.merge('full', 'more', { maxLength: 4 })).toEqual({ value: 'full', caret: 4, truncated: true })
  })
})
