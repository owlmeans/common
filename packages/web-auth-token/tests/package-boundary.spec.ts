import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const source = join(import.meta.dir, '../src')

const sourceFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name)

  return entry.isDirectory() ? sourceFiles(path) : [path]
})

describe('@owlmeans/web-auth-token — package boundary', () => {
  test('does not use consumer-project UI aliases in package source', () => {
    for (const file of sourceFiles(source).filter(file => /\.tsx?$/.test(file))) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/from\s+['"]@\//)
    }
  })

  test('renders the standard dialogs: no private dialog copy, every dialog from @owlmeans/web-panel/dialog', () => {
    for (const name of ['dialog.tsx', 'alert-dialog.tsx']) {
      expect([name, existsSync(join(source, '@/components/ui', name))]).toEqual([name, false])
    }
    for (const file of sourceFiles(source).filter(file => /\.tsx?$/.test(file))) {
      expect([file, /components\/ui\/(?:alert-)?dialog(?:\.js)?['"]/.test(readFileSync(file, 'utf8'))]).toEqual([file, false])
    }
  })
})
