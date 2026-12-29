import { afterEach, describe, expect, test } from 'bun:test'
import fse from 'fs-extra'
import { createHash } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'

import {
  SLOT_BINARY_MAX_BYTES, SOURCE_TOOL_LIMITS, SlotCommandType, SlotFileCommand, SlotRuntimeCapability, SlotShellCommand,
} from '@owlmeans/viable-common'
import type {
  ApplyEditsResult, HashFilesResult, ReadRangeResult, SearchSourcesArgs, SearchSourcesResult, WriteFileIfResult,
} from '@owlmeans/viable-common'

import { FileCommandRefused, SandboxPathError } from '../src/executor/errors.js'
import { createLocalFileHelper } from '../src/executor/files.js'
import { globHelper } from '../src/executor/glob.js'
import { makeLocalSlotExecutor, makeSourceToolsHelper, makeTreeFileHelper } from '../src/executor/index.js'

/** The source commands of the local executor, driven through its dispatcher on real folders. */
describe('viable-sdk — local source commands', () => {
  const roots: string[] = []

  const folder = async (): Promise<string> => {
    const root = await fse.realpath(await fse.mkdtemp(path.join(os.tmpdir(), 'viable-sdk-source-')))
    roots.push(root)

    return root
  }

  const treeOf = async (files: Record<string, string | Uint8Array>): Promise<string> => {
    const root = await folder()
    await Promise.all(Object.entries(files).map(async ([file, content]) => await fse.outputFile(path.join(root, file), content)))

    return root
  }

  const run = async <T>(root: string, command: SlotFileCommand, args: object): Promise<T> =>
    await makeLocalSlotExecutor(root).execute({ type: SlotCommandType.Files, command, args: args as Record<string, unknown> }) as T

  const search = async (root: string, args: SearchSourcesArgs): Promise<SearchSourcesResult> =>
    await run(root, SlotFileCommand.SearchSources, args)

  const sha = (content: string | Uint8Array): string => createHash('sha256').update(content).digest('hex')

  const pathsOf = (found: SearchSourcesResult): string[] => found.hits.map(hit => hit.path)

  afterEach(async () => {
    while (roots.length > 0) await fse.remove(roots.pop() as string)
  })

  test('the runtime info names the source commands and no command that verifies on this machine', async () => {
    const answer = await makeLocalSlotExecutor(await folder()).execute({ type: SlotCommandType.Shell, command: SlotShellCommand.RuntimeInfo, args: {} })

    expect(answer).toEqual({ result: null, capabilities: [SlotRuntimeCapability.SourceTools] })
  })

  describe('searchSources', () => {
    test('finds literal text in every folder but the skipped ones, with its line and context', async () => {
      const root = await treeOf({
        'sources/web/src/a.ts': 'one\r\nconst price = cost(1)\r\nthree\r\n',
        '.agents/note.md': 'PRICE = COST(1)\n',
        ...Object.fromEntries(['node_modules/x', '.git', 'sources/web/dist', 'sources/web/build', '.viable', '.cache']
          .map(dir => [`${dir}/b.ts`, 'price = cost(1)\n'])),
      })

      expect(await search(root, { query: 'price = cost(1)', context: 1 })).toEqual({
        hits: [
          { path: '.agents/note.md', line: 1, text: 'PRICE = COST(1)', before: [], after: [] },
          { path: 'sources/web/src/a.ts', line: 2, text: 'const price = cost(1)', before: ['one'], after: ['three'] },
        ],
        files: 2, skipped: 0, truncated: false,
      })
      expect(pathsOf(await search(root, { query: 'price = cost(1)', caseSensitive: true }))).toEqual(['sources/web/src/a.ts'])
    })

    test('keeps to its folders and globs; a bare name matches at any depth and a route group is a name', async () => {
      const root = await treeOf({
        'sources/web/src/(auth)/page.tsx': 'x marks\n', 'sources/web/src/app.ts': 'x marks\n', 'sources/api/src/app.ts': 'x marks\n', 'top.ts': 'x marks\n',
      })
      const found = async (args: Omit<SearchSourcesArgs, 'query'>): Promise<string[]> => pathsOf(await search(root, { query: 'x marks', ...args }))

      expect(await found({ dirs: ['sources/api'] })).toEqual(['sources/api/src/app.ts'])
      expect(await found({ dirs: [path.join(root, 'sources/web/src/app.ts')] })).toEqual(['sources/web/src/app.ts'])
      expect(await found({ include: ['*.ts'] })).toEqual(['sources/api/src/app.ts', 'sources/web/src/app.ts', 'top.ts'])
      expect(await found({ include: ['*.{ts,tsx}'], exclude: ['sources/web/**'] })).toEqual(['sources/api/src/app.ts', 'top.ts'])
      expect(await found({ include: ['sources/web/src/(auth)/*.tsx'] })).toEqual(['sources/web/src/(auth)/page.tsx'])
      expect(await found({ include: ['!*.ts'] })).toEqual(['sources/web/src/(auth)/page.tsx'])
    })

    test('enters an installed package that is named, with what is built in it and without what is installed in it', async () => {
      const root = await treeOf({
        'node_modules/@own/kit/build/index.js': 'x marks\n', 'node_modules/@own/kit/node_modules/deep/index.js': 'x marks\n',
        'node_modules/@own/other/index.js': 'x marks\n', 'node_modules/plain/dist/index.js': 'x marks\n', 'sources/web/build/a.js': 'x marks\n',
        'sources/web/src/a.ts': 'x marks\n',
      })
      const found = async (...dirs: string[]): Promise<string[]> => pathsOf(await search(root, { query: 'x marks', dirs }))

      expect(await found('node_modules/@own/kit')).toEqual(['node_modules/@own/kit/build/index.js'])
      expect(await found('node_modules/@own/kit/build', 'node_modules/plain', 'sources'))
        .toEqual(['node_modules/@own/kit/build/index.js', 'node_modules/plain/dist/index.js', 'sources/web/src/a.ts'])
      expect(await found('node_modules/@own')).toEqual(['node_modules/@own/kit/build/index.js', 'node_modules/@own/other/index.js'])
      for (const dir of ['node_modules', 'node_modules/@own/kit/node_modules', 'sources/web/build']) {
        expect((await search(root, { query: 'x marks', dirs: [dir] })).error).toContain('is not searched')
      }
    })

    test('says in words what it cannot search', async () => {
      const root = await treeOf({ 'a.ts': 'a\n', 'node_modules/x/b.ts': 'a\n' })

      expect((await search(root, { query: 'a(', regex: true })).error).toContain('nvalid regular expression')
      expect((await search(root, { query: '' })).error).toBe('the query is empty')
      expect((await search(root, { query: 'a*', regex: true })).error).toBe('the query matches everything')
      expect((await search(root, { query: 'a', dirs: ['node_modules'] })).error).toContain('name its own folder: node_modules/<name>')
      expect((await search(root, { query: 'a', include: ['node_modules/**'] })).error).toContain('is not searched')
      for (const include of [['../*.ts'], ['*a*b*c*d*e*'], ['x'.repeat(201)], Array(21).fill('*.ts')]) {
        expect((await search(root, { query: 'a', include })).error).toContain('a glob may have')
      }
    })

    test('counts what it left out, and calls the answer cut when a match may be missing', async () => {
      const large = 'x marks\n'.repeat(SOURCE_TOOL_LIMITS.maxFileBytes / 8 + 1)
      const root = await treeOf({ 'a.ts': 'x marks\n', 'image.bin': Buffer.from([0x78, 0, 1]), '.env': 'KEY=x marks\n', '.env.example': 'KEY=\n' })

      expect(await search(root, { query: 'x marks' })).toEqual({
        hits: [{ path: 'a.ts', line: 1, text: 'x marks' }], files: 2, skipped: 2, truncated: false,
      })
      await fse.outputFile(path.join(root, 'large.ts'), large)
      expect(await search(root, { query: 'x marks' })).toMatchObject({ files: 2, skipped: 3, truncated: true })
    })

    test('keeps to its bounds: hits, line length and files', async () => {
      const { maxFiles, maxHits, maxLineChars } = SOURCE_TOOL_LIMITS
      const root = await treeOf({ 'a.ts': 'x marks\n'.repeat(maxHits), 'b.ts': `x marks ${'y'.repeat(maxLineChars)}\n` })

      expect(await search(root, { query: 'x marks', include: ['a.ts'] })).toMatchObject({ files: 1, truncated: false })
      const cut = await search(root, { query: 'x marks', maxHits: maxHits * 10 })
      expect([cut.hits.length, cut.truncated]).toEqual([maxHits, true])
      expect(await search(root, { query: 'x marks', maxHits: 2 })).toMatchObject({ hits: [{ line: 1 }, { line: 2 }], truncated: true })
      expect((await search(root, { query: 'x marks', include: ['b.ts'] })).hits[0].text).toHaveLength(maxLineChars + 1)

      const names = Array.from({ length: maxFiles + 5 }, (_, index) => path.join(root, 'many', `${index}.md`))
      await fse.ensureDir(path.join(root, 'many'))
      for (let at = 0; at < names.length; at += 500) await Promise.all(names.slice(at, at + 500).map(async file => await fse.writeFile(file, 'y')))
      expect(await search(root, { query: 'x marks', dirs: ['many'] })).toEqual({ hits: [], files: maxFiles, skipped: 5, truncated: true })
    }, 60_000)

    test('answers what it has when its time is over', async () => {
      const root = await treeOf(Object.fromEntries(Array.from({ length: 200 }, (_, index) => [`d${index}/a.ts`, 'x marks\n'])))
      const tools = makeSourceToolsHelper({
        root, files: makeTreeFileHelper({ resolve: file => path.resolve(root, file), escaped: file => new SandboxPathError(file) }),
        list: globHelper.list, refused: reason => new FileCommandRefused(reason), searchMs: 1,
      })

      const answer = await tools.searchSources({ query: 'x marks' })
      expect(answer.truncated).toBe(true)
      expect(answer.hits.length).toBeLessThan(200)
    })

    test('a regular expression is matched line by line, a byte order mark aside', async () => {
      const root = await treeOf({ 'a.ts': '\uFEFFimport a\r\nexport b\r\n', 'b.ts': ' import a\n' })

      expect(await search(root, { query: '^import\\b.*a$', regex: true })).toEqual({
        hits: [{ path: 'a.ts', line: 1, text: 'import a' }], files: 2, skipped: 0, truncated: false,
      })
    })

    // The first backtracks past any patience; Bun gives up on the second and says "no match", though the line matches.
    test.each([
      ['a*a*a*a*a*a*a*a*a*a*c', 'a'.repeat(400)],
      ['(?:(?:a+)+x|a+b)$', `${'a'.repeat(32)}b`],
    ])('a hostile pattern %s costs its file, never the process', async (query, line) => {
      const root = await treeOf({ 'a.ts': 'aac\naab\n', 'evil.txt': `${line}\n` })
      let beats = 0
      const pulse = setInterval(() => { beats++ }, 20)
      const from = performance.now()
      const answer = await search(root, { query, regex: true })
      clearInterval(pulse)
      const took = performance.now() - from

      expect(answer).toMatchObject({ hits: [{ path: 'a.ts' }], files: 1, skipped: 1, truncated: true })
      expect(took).toBeLessThan(10_000)
      expect(beats).toBeGreaterThan(took / 20 / 3)
    }, 30_000)

    test('gives a pattern up after a few files, and one that hangs on an empty line at once', async () => {
      const root = await treeOf(Object.fromEntries(Array.from({ length: 40 }, (_, index) => [`${index}.txt`, `${'a'.repeat(400)}\n`])))

      const answer = await search(root, { query: 'a*a*a*a*a*a*a*a*a*a*c', regex: true })
      expect(answer).toMatchObject({ hits: [], files: 0, skipped: 40, truncated: true })
      expect(answer.error).toContain('takes too long')
    }, 40_000)

    test('does not follow a link out of the project', async () => {
      const outside = await treeOf({ 'secret.ts': 'x marks\n' })
      const root = await treeOf({ 'a.ts': 'x marks\n' })
      await fse.symlink(outside, path.join(root, 'out'))
      await fse.symlink(path.join(outside, 'secret.ts'), path.join(root, 'secret.ts'))

      expect(pathsOf(await search(root, { query: 'x marks' }))).toEqual(['a.ts'])
      expect(pathsOf(await search(root, { query: 'x marks', include: ['out/**', 'out/secret.ts', 'secret.ts'] }))).toEqual([])
      await expect(search(root, { query: 'x marks', dirs: ['out'] })).rejects.toThrow(SandboxPathError)
      await expect(search(root, { query: 'x marks', dirs: ['../'] })).rejects.toThrow(SandboxPathError)
    })
  })

  describe('readRange and hashFiles', () => {
    test('a range comes with the hash of the whole file; a missing file has none', async () => {
      const content = 'one\ntwo\nthree\n'
      const root = await treeOf({ 'a.ts': content })

      expect(await run<ReadRangeResult>(root, SlotFileCommand.ReadRange, { filePath: 'a.ts', from: 2, lines: 1 }))
        .toEqual({ text: 'two', from: 2, to: 2, total: 3, hash: sha(content) })
      expect(await run<ReadRangeResult>(root, SlotFileCommand.ReadRange, { filePath: 'none/b.ts' })).toEqual({})
    })

    test('refuses in words what is not a text file, and a link out of the project', async () => {
      const outside = await treeOf({ 'secret.ts': 'x\n' })
      const root = await treeOf({ 'a.bin': Buffer.from([1, 0, 2]), 'dir/a.ts': 'x\n', 'big.txt': Buffer.alloc(SLOT_BINARY_MAX_BYTES + 1, 'a') })
      await fse.symlink(path.join(outside, 'secret.ts'), path.join(root, 'secret.ts'))
      const read = async (filePath: string): Promise<ReadRangeResult> => await run(root, SlotFileCommand.ReadRange, { filePath })

      await expect(read('a.bin')).rejects.toThrow('a.bin is a binary file, not text')
      await expect(read('dir')).rejects.toThrow('dir is not a file')
      await expect(read('big.txt')).rejects.toThrow('big.txt is too large')
      await expect(read('secret.ts')).rejects.toThrow(SandboxPathError)
      await expect(run(root, SlotFileCommand.HashFiles, { paths: ['secret.ts'] })).rejects.toThrow(SandboxPathError)
    })

    test('hashes the bytes of each file under the name it was asked by', async () => {
      const bytes = Buffer.from([0, 255, 128])
      const root = await treeOf({ 'a.bin': bytes, 'dir/b.ts': 'b' })
      const absolute = path.join(root, 'dir/b.ts')

      expect(await run<HashFilesResult>(root, SlotFileCommand.HashFiles, { paths: ['a.bin', absolute, 'none.ts', 'dir'] }))
        .toEqual({ hashes: { 'a.bin': sha(bytes), [absolute]: sha('b'), 'none.ts': null, dir: null } })
      await expect(run(root, SlotFileCommand.HashFiles, { paths: Array(SOURCE_TOOL_LIMITS.maxHashes + 1).fill('a.bin') }))
        .rejects.toThrow(FileCommandRefused)
    })
  })

  describe('writeFileIf and applyEdits', () => {
    const write = async (root: string, filePath: string, content: string, expected: string): Promise<WriteFileIfResult> =>
      await run(root, SlotFileCommand.WriteFileIf, { filePath, content, expect: expected })

    const edit = async (root: string, filePath: string, expected: string, edits: object[]): Promise<ApplyEditsResult> =>
      await run(root, SlotFileCommand.ApplyEdits, { filePath, expect: expected, edits })

    test('writes what was expected, folders included, and answers the hash the file has now', async () => {
      const root = await folder()

      expect(await write(root, 'a/b/c.ts', 'one', 'absent')).toEqual({ written: true, hash: sha('one') })
      expect(await write(root, 'a/b/c.ts', 'two', sha('one'))).toEqual({ written: true, hash: sha('two') })
      expect(await fse.readFile(path.join(root, 'a/b/c.ts'), 'utf-8')).toBe('two')
      expect(await fse.readdir(path.join(root, 'a/b'))).toEqual(['c.ts'])
    })

    test('a mismatch writes nothing and answers the current hash', async () => {
      const root = await treeOf({ 'a.ts': 'held' })

      expect(await write(root, 'a.ts', 'new', 'absent')).toEqual({ written: false, hash: sha('held') })
      expect(await write(root, 'a.ts', 'new', sha('other'))).toEqual({ written: false, hash: sha('held') })
      expect(await write(root, 'none/b.ts', 'new', sha('other'))).toEqual({ written: false, hash: null })
      expect(await edit(root, 'a.ts', sha('other'), [{ find: 'held', replace: 'new' }])).toEqual({ applied: false, hash: sha('held'), changed: true })
      expect(await edit(root, 'b.ts', sha('other'), [{ find: 'held', replace: 'new' }])).toEqual({ applied: false, hash: null, changed: true })
      expect(await fse.readFile(path.join(root, 'a.ts'), 'utf-8')).toBe('held')
      expect(await fse.readdir(root)).toEqual(['a.ts'])
    })

    test('of concurrent writers of one file only one wins, by whatever name each knows it', async () => {
      const root = await treeOf({ 'real/a.ts': 'held' })
      await fse.symlink(path.join(root, 'real'), path.join(root, 'link'))
      const names = ['real/a.ts', 'link/a.ts', path.join(root, 'real/a.ts')]

      const written = await Promise.all(Array.from({ length: 12 }, async (_, index) =>
        await write(root, names[index % 3], `writer ${index}`, sha('held'))))
      const winners = written.flatMap((answer, index) => answer.written ? [index] : [])
      expect(winners).toHaveLength(1)
      const content = `writer ${winners[0]}`
      expect(await fse.readFile(path.join(root, 'real/a.ts'), 'utf-8')).toBe(content)
      expect(written.filter(answer => !answer.written).every(answer => answer.hash === sha(content))).toBe(true)

      const created = await Promise.all(['x', 'y'].map(async text => await write(root, 'new/b.ts', text, 'absent')))
      expect(created.filter(answer => answer.written)).toHaveLength(1)

      const edited = await Promise.all(['x', 'y'].map(async replace => await edit(root, 'real/a.ts', sha(content), [{ find: 'writer', replace }])))
      expect(edited.filter(answer => answer.applied)).toHaveLength(1)
    })

    test('a plain write and a conditional one never run into each other', async () => {
      const root = await treeOf({ 'a.ts': 'held' })
      const helper = createLocalFileHelper(root)

      // Whichever comes first, the other sees the file as it left it: the plain text is never written over.
      await Promise.all([write(root, 'a.ts', 'conditional', sha('held')), helper.writeFile('a.ts', 'plain')])
      expect(await fse.readFile(path.join(root, 'a.ts'), 'utf-8')).toBe('plain')
    })

    test('an edit keeps line endings, the byte order mark and the file mode', async () => {
      const root = await treeOf({ 'a.sh': '\uFEFFone\r\ntwo\r\nthree\r\n' })
      const file = path.join(root, 'a.sh')
      await fse.chmod(file, 0o775)

      const answer = await edit(root, 'a.sh', sha(await fse.readFile(file)), [{ find: 'one\ntwo', replace: '1\n2\n2b' }])
      const expected = '\uFEFF1\r\n2\r\n2b\r\nthree\r\n'
      expect(answer).toEqual({ applied: true, hash: sha(expected) })
      expect(await fse.readFile(file)).toEqual(Buffer.from(expected))
      expect((await fse.stat(file)).mode & 0o777).toBe(0o775)
    })

    test('one edit that cannot be made leaves the file as it was', async () => {
      const root = await treeOf({ 'a.ts': 'one two two\n' })
      const hash = sha('one two two\n')

      expect(await edit(root, 'a.ts', hash, [{ find: 'one', replace: '1' }, { find: 'two', replace: '2' }]))
        .toEqual({ applied: false, hash, failed: { index: 1, reason: 'ambiguous', count: 2 } })
      expect(await fse.readFile(path.join(root, 'a.ts'), 'utf-8')).toBe('one two two\n')
    })

    test('refuses what an edit would damage, too many edits, and a write without content', async () => {
      const latin = Buffer.from([0x63, 0x61, 0x66, 0xe9])
      const root = await treeOf({ 'latin.txt': latin, 'a.bin': Buffer.from([1, 0, 2]) })

      await expect(edit(root, 'latin.txt', sha(latin), [{ find: 'c', replace: 'k' }])).rejects.toThrow('not UTF-8')
      await expect(edit(root, 'a.bin', sha(Buffer.from([1, 0, 2])), [{ find: 'c', replace: 'k' }])).rejects.toThrow('binary file')
      await expect(edit(root, 'latin.txt', sha(latin), Array(SOURCE_TOOL_LIMITS.maxEdits + 1).fill({ find: 'c', replace: 'k' })))
        .rejects.toThrow(FileCommandRefused)
      await expect(run(root, SlotFileCommand.WriteFileIf, { filePath: 'new.ts', expect: 'absent' })).rejects.toThrow('no content')
      expect(await fse.readFile(path.join(root, 'latin.txt'))).toEqual(latin)
    })

    test('stays inside the project: a climb and a link out are refused, a link inside is written through', async () => {
      const outside = await treeOf({ 'secret.ts': 'held' })
      const root = await treeOf({ 'real.ts': 'held' })
      await fse.symlink(outside, path.join(root, 'out'))
      await fse.symlink(path.join(outside, 'secret.ts'), path.join(root, 'secret.ts'))
      await fse.symlink('real.ts', path.join(root, 'link.ts'))

      for (const file of ['../x.ts', 'out/new.ts', 'out/deep/new.ts', 'out/secret.ts', 'secret.ts']) {
        await expect(write(root, file, 'new', 'absent')).rejects.toThrow(SandboxPathError)
        await expect(edit(root, file, sha('held'), [{ find: 'held', replace: 'new' }])).rejects.toThrow(SandboxPathError)
      }
      expect(await fse.readdir(outside)).toEqual(['secret.ts'])
      expect(await fse.readFile(path.join(outside, 'secret.ts'), 'utf-8')).toBe('held')

      expect((await write(root, 'link.ts', 'new', sha('held'))).written).toBe(true)
      expect(await fse.readFile(path.join(root, 'real.ts'), 'utf-8')).toBe('new')
      expect((await fse.lstat(path.join(root, 'link.ts'))).isSymbolicLink()).toBe(true)
    })
  })
})
