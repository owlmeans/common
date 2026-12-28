import { describe, expect, test } from 'bun:test'
import { textUtils } from '../src/utils/text.js'
import * as barrel from '../src/index.js'

describe('viable-common - textUtils.clip', () => {
  test('a text within the bound is whole; a longer one is cut to it and says so', () => {
    expect(textUtils.clip('orders', 6)).toBe('orders')
    expect(textUtils.clip('orders list', 7)).toBe('orders…')
    // The space before the cut goes with it.
    expect(textUtils.clip('orders list', 8)).toBe('orders…')
    expect(textUtils.clip('orders', 1)).toBe('…')
    expect(textUtils.clip('orders', 0)).toBe('')
  })

  test('a surrogate pair is never cut in half', () => {
    expect(textUtils.clip('ab😀cd', 4)).toBe('ab…')
    expect(textUtils.clip('ab😀cd', 5)).toBe('ab😀…')
  })

  test('exported through the barrel', () => {
    expect(barrel.textUtils).toBe(textUtils)
  })
})
