import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { VoiceFailureKind } from '@owlmeans/client-voice'
import { i18nHelper, LIB_NAMESPACE } from '@owlmeans/i18n'
import en from '../src/i18n/en.json' with { type: 'json' }
import pl from '../src/i18n/pl.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import be from '../src/i18n/be.json' with { type: 'json' }
import uk from '../src/i18n/uk.json' with { type: 'json' }
import es from '../src/i18n/es.json' with { type: 'json' }
import de from '../src/i18n/de.json' with { type: 'json' }
import fr from '../src/i18n/fr.json' with { type: 'json' }
import '../src/i18n.js'
import { WEB_VOICE_RESOURCE } from '../src/consts.js'
import { makeVoiceText } from '../src/strings.js'

const LANGUAGES: Record<string, unknown> = { en, pl, ru, be, uk, es, de, fr }

const leaves = (value: unknown, prefix = ''): string[] => typeof value !== 'object' || value == null
  ? [prefix]
  : Object.entries(value as Record<string, unknown>)
    .flatMap(([key, child]) => leaves(child, prefix === '' ? key : `${prefix}.${key}`))

const valueOf = (resource: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], resource)

const placeholders = (text: string): string[] => [...text.matchAll(/\{([\w-]+)\}/g)].map(match => match[1]).sort()

const sourceFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name)
  return entry.isDirectory() ? sourceFiles(path) : /\.tsx?$/.test(entry.name) ? [path] : []
})

describe('@owlmeans/web-voice — i18n', () => {
  const keys = leaves(en).sort()

  test('every language has every English key, the same placeholders, and nothing else', () => {
    for (const [language, resource] of Object.entries(LANGUAGES)) {
      expect({ language, keys: leaves(resource).sort() }).toEqual({ language, keys })
      for (const key of keys) {
        const text = valueOf(resource, key)
        expect(typeof text === 'string' && text.trim() !== '').toBe(true)
        expect({ language, key, placeholders: placeholders(text as string) })
          .toEqual({ language, key, placeholders: placeholders(valueOf(en, key) as string) })
      }
    }
  })

  test('every failure kind has a string; every literal key in the sources exists', () => {
    for (const kind of Object.values(VoiceFailureKind)) {
      expect(keys).toContain(`failure.${kind}`)
    }
    const literal = /\btext\(\s*'([a-z][\w.-]*)'/g
    let found = 0
    for (const file of sourceFiles(join(import.meta.dir, '../src'))) {
      for (const match of readFileSync(file, 'utf8').matchAll(literal)) {
        found += 1
        expect({ file, key: match[1], known: keys.includes(match[1]) }).toEqual({ file, key: match[1], known: true })
      }
    }
    expect(found).toBeGreaterThan(0)
  })

  test('the bundles are registered in the lib namespace and read without an i18n instance', () => {
    expect(valueOf(i18nHelper.resolveI18nResource('pl', WEB_VOICE_RESOURCE, LIB_NAMESPACE), 'button.start')).toBe('Dyktuj')

    expect(makeVoiceText('de').text('button.start')).toBe('Diktieren')
    expect(makeVoiceText('de-AT').text('button.start')).toBe('Diktieren')
    expect(makeVoiceText('pt').text('button.start')).toBe('Dictate')
    expect(makeVoiceText().locale).toBe('en')
    expect(makeVoiceText('fr').text('failure.too-long', { max: '5:00' })).toBe('L’enregistrement est trop long. Restez sous 5:00.')
    expect(makeVoiceText('en').text('nothing.here')).toBe('nothing.here')
  })

  test('durations read as a clock', () => {
    const text = makeVoiceText('en')

    expect([0, 999, 7_000, 59_999, 60_000, 299_000, 300_000, Number.NaN, -5].map(text.duration))
      .toEqual(['0:00', '0:00', '0:07', '0:59', '1:00', '4:59', '5:00', '0:00', '0:00'])
  })
})
