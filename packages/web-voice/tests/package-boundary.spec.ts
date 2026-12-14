import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const source = join(import.meta.dir, '../src')
const build = join(import.meta.dir, '../build')

const filesOf = (dir: string, pattern: RegExp): string[] => !existsSync(dir) ? [] : readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name)

  return entry.isDirectory() ? filesOf(path, pattern) : pattern.test(entry.name) ? [path] : []
})

describe('@owlmeans/web-voice — package boundary', () => {
  const files = filesOf(source, /\.tsx?$/)

  test('never imports the consumer\'s `@/` alias, in the sources or the emitted modules', () => {
    for (const file of [...files, ...filesOf(build, /\.js$/)]) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/from\s+['"]@\//)
    }
  })

  test('builds on web-panel only, never logs through console, never defines theme tokens', () => {
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      expect(text).not.toMatch(/from\s+['"]@owlmeans\/(mui|client)-panel/)
      expect(text).not.toMatch(/\bconsole\./)
    }
    for (const file of filesOf(source, /\.css$/).filter(file => !file.endsWith('/@/globals.css'))) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/:root|\.dark\s*\{/)
    }
  })

  test('never renders a natively disabled control and never names a provider', () => {
    for (const file of files.filter(file => file.endsWith('.tsx') && !file.includes('/@/'))) {
      // A native control (or a primitive rendering one) is never disabled: `aria-disabled` keeps it explainable.
      expect(readFileSync(file, 'utf8')).not.toMatch(/<(button|input|textarea|select|fieldset|Button|Input|Textarea)\b[^>]*?\sdisabled(=|\s|>)/)
    }
    for (const file of files) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/openai/i)
    }
  })
})
