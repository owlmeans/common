import { makePipeline } from '@owlmeans/agent'
import type { PipelineModel } from '@owlmeans/agent'
import { logger } from '@owlmeans/log'
import { PackageVerdictKind } from '@owlmeans/package-inspector'
import type { PackageVerdict } from '@owlmeans/package-inspector'
import { DOCS_CRAWL_INTENT, PackagesStep, ResearchGapCode, ResearchRole, SourceStatus } from '../consts.js'
import type { ResearchDeps, ResearchGap } from '../types.js'
import { textUtils } from '../utils/text.js'
import { packageEntryUtils } from '../utils/entry.js'
import { needUtils } from '../utils/need.js'
import type { SourceCloner } from './clone/types.js'
import type { RunArea } from './area/types.js'
import {
  CODE_INSTRUCTION, CODE_ROLE, NEED_CODE_INSTRUCTION, NEED_CODE_ROLE, NEED_DECLARATIONS_HEADING, NEED_INSTRUCTION, NOTES_INSTRUCTION,
  REPO_DOCS_ROLE, VERDICTS_FILE, packagesSpec,
} from './packages/consts.js'
import type { PackagesStepImpl as Step } from './packages/types.local.js'
import type {
  PackageNotes, PackageNotesRef, PackageRead, PackagesInput, PackagesInspected, PackagesOutput, PackagesState, PackageVerdictSummary,
} from './packages/types.js'
import type { SourceRecord } from './area/types.js'
import type { ResearchCodeFile } from './types.js'
import type { ResearchKit } from './types.local.js'

const log = logger('web-research:packages')

/** `research:packages`. The read and notes loops are guarded per package by its own record. */
export const makePackagesPipeline = (kit: ResearchKit): PipelineModel<PackagesState, ResearchDeps> => {
  const { wiring, limits, sources } = kit
  const stamp = (): string => new Date().toISOString()
  const clamp = (value: number | undefined, ceiling: number): number => Math.max(1, Math.min(Math.floor(value ?? ceiling), ceiling))

  const requested = (input: PackagesInput) => input.packages.slice(0, limits.maxPackages)
  /** The input's need, capped — `null` when none is given. */
  const needOf = (input: PackagesInput): string | null =>
    input.need != null && input.need.trim() !== '' ? textUtils.cap(input.need.trim(), limits.instructionChars) : null
  /** What the screen judges the sources for. */
  const purposeOf = (input: PackagesInput): string =>
    `usage notes for the packages ${textUtils.line(requested(input).map(request => request.name).join(', '), 200)}`
  const isCode = (record: SourceRecord): boolean => record.role === CODE_ROLE || record.role === NEED_CODE_ROLE
  const keyOf = (index: number): string => `k${String(index + 1).padStart(2, '0')}`
  const genuineOf = (verdicts: readonly PackageVerdict[]): PackageVerdict[] =>
    verdicts.filter(verdict => verdict.verdict === PackageVerdictKind.Genuine)

  const summary = (verdict: PackageVerdict): PackageVerdictSummary => ({
    name: verdict.name, verdict: verdict.verdict, reasons: verdict.reasons, downloads: verdict.downloads,
    ...(verdict.lookalikeOf != null ? { lookalikeOf: verdict.lookalikeOf } : {}),
    ...(verdict.findings[0] != null ? { detail: verdict.findings[0].detail } : {}),
    ...(verdict.facts?.latest != null ? { latest: verdict.facts.latest } : {}),
    ...(verdict.chosen != null ? { chosen: verdict.chosen.version } : {}),
  })

  /** The release the notes describe: the install policy's chosen one, else the registry's latest. */
  const versionOf = (verdict: PackageVerdict): string | undefined => verdict.chosen?.version ?? verdict.facts?.latest

  const factsText = (verdict: PackageVerdict): string => {
    const facts = verdict.facts
    const entry = packageEntryUtils.section(verdict.name, facts?.entry, facts?.readme)
    const version = versionOf(verdict)
    return [
      `# Package: ${verdict.name}`,
      ...(version != null ? [`Current version: ${version} (major ${version.split('.')[0]})`] : []),
      ...(facts?.description != null ? [`Description: ${textUtils.line(facts.description, 300)}`] : []),
      ...(facts?.license != null ? [`License: ${facts.license}`] : []),
      ...(verdict.docs.homepage != null ? [`Homepage: ${verdict.docs.homepage}`] : []),
      ...(verdict.docs.repository != null ? [`Repository: ${verdict.docs.repository}`] : []),
      ...(facts?.deprecated != null ? [`DEPRECATED: ${textUtils.line(facts.deprecated, 300)}`] : []),
      ...(verdict.downloads != null ? [`Weekly downloads: ${verdict.downloads}`] : []),
      ...(verdict.intent != null ? [`Wanted for: ${textUtils.line(verdict.intent, 200)}`] : []),
      // How the package is imported, as its manifest and its readme say — what the Imports section derives from.
      ...(entry !== '' ? ['', entry] : []),
    ].join('\n')
  }

  /** Headings one level deeper, outside code fences — a package's notes nested under its own heading. */
  const demote = (markdown: string): string => {
    let fenced = false
    return markdown.split('\n').map(line => {
      if (/^\s*```/.test(line)) fenced = !fenced
      return !fenced && /^#{1,5}\s/.test(line) ? `#${line}` : line
    }).join('\n')
  }

  const verdictsOf = async (runId: string): Promise<PackageVerdict[]> => await kit.area(runId).read<PackageVerdict[]>(VERDICTS_FILE) ?? []

  /** The repository's documentation index pages (≤ `maxRepoDocs` read), cloned like any page; a missing one is skipped silently. */
  const readRepositoryDocs = async (
    verdict: PackageVerdict, key: string, cloner: SourceCloner, signal: AbortSignal, proxyKey: string | undefined,
  ): Promise<number> => {
    const repository = verdict.facts?.repository
    if (wiring.repositoryDocs == null || repository == null) return 0
    let read = 0
    for (const [at, url] of wiring.repositoryDocs.pages(repository).entries()) {
      if (read >= limits.maxRepoDocs) break
      const record = await cloner.collect(`${key}-r${String(at + 1).padStart(2, '0')}`, url, {
        limits: limits.implementationCollect, group: verdict.name, role: REPO_DOCS_ROLE, signal, ...(proxyKey != null ? { key: proxyKey } : {}),
      })
      if (record.status === SourceStatus.Ok) read++
    }
    return read
  }

  /**
   * The package's own files become sources — `package.json` first, then the declarations matching the
   * need (`matches`, role `code-need`), then type declarations, then the rest, bounded — when the readme
   * and documentation read are thin (< `thinDocsChars`), when a need is given and no code block of them
   * shows it (`needUtils.covers`), or when `force`d (the notes said their sources lack the need's API).
   * The screen reads them like any other.
   */
  const studyCode = async (
    verdict: PackageVerdict, key: string, area: RunArea, cloner: SourceCloner, need: string | null, force = false,
  ): Promise<{ thin?: boolean, uncovered?: boolean, code?: number, codeError?: string }> => {
    const read = (await area.units()).filter(record => record.group === verdict.name && record.status === SourceStatus.Ok)
    const chars = read.reduce((sum, record) => sum + (record.chars ?? 0), 0)
    const thin = chars < limits.thinDocsChars
    let uncovered = false
    if (!thin && !force) {
      const terms = need != null ? needUtils.terms(need) : []
      if (terms.length === 0) return {}
      // Long documentation is not documentation of the need: a code block of it must show the need's words.
      const docs = await sources.load(read.filter(record => !isCode(record)))
      if (needUtils.covers(docs.map(source => source.text).join('\n\n'), terms)) return {}
      uncovered = true
    }
    const reason = thin ? { thin: true } : uncovered ? { uncovered: true } : {}
    if (wiring.code == null) return reason
    const version = versionOf(verdict)
    let files: ResearchCodeFile[]
    try {
      files = await wiring.code.files({ name: verdict.name, ...(version != null ? { version } : {}), ...(need != null ? { need } : {}) })
    } catch (error) {
      log.warn('Package code not read', { name: verdict.name, error })
      return { ...reason, codeError: (error as Error).message }
    }
    const matched = (file: ResearchCodeFile): boolean => Array.isArray(file.matches) && file.matches.length > 0
    const rank = (file: ResearchCodeFile): number =>
      /(^|\/)package\.json$/.test(file.path) ? 0 : matched(file) ? 1 : /\.d\.[cm]?ts$/.test(file.path) ? 2 : 3
    const ordered = files
      .filter(file => typeof file?.path === 'string' && typeof file.text === 'string' && file.text.trim() !== '')
      .map((file, at) => ({ file, at }))
      .sort((a, b) => rank(a.file) - rank(b.file) || a.at - b.at)
      .map(entry => entry.file)
    let used = 0
    let code = 0
    for (const file of ordered) {
      if (code >= limits.maxCodeFiles || used >= limits.codeChars) break
      const text = textUtils.cap(file.text.trim(), Math.min(limits.codeFileChars, limits.codeChars - used))
      used += text.length
      const fence = /\.json$/.test(file.path) ? 'json' : /\.[cm]?tsx?$/.test(file.path) ? 'ts' : /\.[cm]?jsx?$/.test(file.path) ? 'js' : ''
      const forNeed = need != null && matched(file)
      await cloner.text(`${key}-c${String(code + 1).padStart(2, '0')}`, `package:${verdict.name}${version != null ? `@${version}` : ''}/${file.path}`,
        `# ${file.path}\n\n\`\`\`${fence}\n${text}\n\`\`\`\n`, {
          group: verdict.name, role: forNeed ? NEED_CODE_ROLE : CODE_ROLE,
          title: forNeed ? `${verdict.name} ${file.path} — declarations for the need: ${textUtils.line(file.matches!.join(', '), 160)}` : `${verdict.name} ${file.path}`,
        })
      code++
    }
    return { ...reason, code }
  }

  /** The need's declarations as the notes render them — the package's own text, bounded, every fence closed. */
  const declarationsOf = (loaded: readonly { text: string }[]): string => {
    const parts: string[] = []
    let used = 0
    for (const source of loaded) {
      const room = limits.needCodeChars - used
      if (room < 200) break
      let body = textUtils.cap(source.text.trim().replace(/^#\s+([^\n]+)\n+/, (_, path: string) => `### ${path}\n\n`), room)
      if ((body.match(/^```/gm) ?? []).length % 2 === 1) body = `${body}\n\`\`\``
      parts.push(body)
      used += body.length
    }
    return `## ${NEED_DECLARATIONS_HEADING}\n\n${parts.join('\n\n')}`
  }

  /** One genuine package's usage notes from its usable sources: one Writer call, the package's structure around it. */
  const writeNotes = async (input: PackagesInput, verdict: PackageVerdict, key: string, area: RunArea, group: SourceRecord[]): Promise<PackageNotes> => {
    const loaded = await sources.load(sources.usable(group))
    if (loaded.length === 0) return { name: verdict.name, cited: 0, sources: 0 }
    const fitted = sources.fit(loaded)
    const context = input.context != null && input.context.trim() !== ''
      ? `\n\n## Product context\n\n${textUtils.cap(input.context.trim(), limits.contextChars)}` : ''
    const need = needOf(input)
    const studied = loaded.some(source => isCode(source.record))
    const declarations = need != null ? loaded.filter(source => source.record.role === NEED_CODE_ROLE) : []
    const instruction = [
      NOTES_INSTRUCTION, ...(studied ? [CODE_INSTRUCTION] : []), ...(need != null ? [NEED_INSTRUCTION] : []),
      ...(declarations.length > 0 ? [NEED_CODE_INSTRUCTION] : []),
    ].join('\n\n')
    const answer = await wiring.models.text(ResearchRole.Writer, {
      instruction, content: `${factsText(verdict)}${context}${need != null ? `\n\n## The need\n\n${need}` : ''}\n\n# Sources\n\n${fitted.text}`,
    }, { action: 'research-package-notes' })
    const body = answer.replace(/^#\s[^\n]*\n+/, '').replace(/\n#{1,2}\s+Sources\b[\s\S]*$/i, '').trim()
    const check = sources.check(body, fitted.refs.length)
    // The entry points are the package's facts, written by the package — the skill writer reads them here.
    const entry = packageEntryUtils.section(verdict.name, verdict.facts?.entry, verdict.facts?.readme)
    const text = [
      `# ${verdict.name} — usage notes`,
      `Version ${versionOf(verdict) ?? 'unknown'} · ${verdict.facts?.license ?? 'license unknown'}${verdict.docs.homepage != null ? ` · ${verdict.docs.homepage}` : ''}`,
      ...(entry !== '' ? [entry] : []),
      body,
      // The need's declarations as the package declares them — what the skill's need recipe is written from.
      ...(declarations.length > 0 ? [declarationsOf(declarations)] : []),
      sources.list(fitted.refs),
    ].join('\n\n') + '\n'
    const path = area.path('packages', `${key}.notes.md`)
    await wiring.store.sources.put(path, text)
    return { name: verdict.name, notes: path, cited: check.cited.length, sources: fitted.refs.length }
  }

  const inspect: Step = {
    step: PackagesStep.Inspect,
    skipWhen: async (state, ctx) => state.inspectAt != null || await kit.area(ctx.runId).step(PackagesStep.Inspect) != null,
    run: async (state, ctx) => {
      const area = kit.area(ctx.runId)
      if (wiring.inspector == null) {
        await area.saveStep(PackagesStep.Inspect, { unavailable: true, count: 0, genuine: 0 } satisfies PackagesInspected)
        return { inspectAt: stamp(), inspected: 0, genuine: 0 }
      }
      const verdicts = await wiring.inspector.inspectAll(requested(state.input).map(request => ({
        name: request.name.trim(), ...(request.intent != null ? { intent: request.intent } : {}),
      })))
      await area.write(VERDICTS_FILE, verdicts)
      const genuine = genuineOf(verdicts).length
      await area.saveStep(PackagesStep.Inspect, { count: verdicts.length, genuine } satisfies PackagesInspected)
      ctx.report(`${genuine} of ${verdicts.length} packages genuine`)
      return { inspectAt: stamp(), inspected: verdicts.length, genuine }
    },
  }

  const read: Step = {
    step: PackagesStep.Read,
    skipWhen: async (state, ctx) => state.readAt != null || await kit.area(ctx.runId).step(PackagesStep.Read) != null,
    run: async (state, ctx) => {
      const area = kit.area(ctx.runId)
      const cloner = kit.cloner(area)
      const verdicts = await verdictsOf(ctx.runId)
      let count = 0
      for (const [index, verdict] of verdicts.entries()) {
        if (verdict.verdict !== PackageVerdictKind.Genuine) continue
        const key = keyOf(index)
        const unit = `packages/${key}.read.json`
        let done = await area.read<PackageRead>(unit)
        if (done == null) {
          const readme = verdict.facts?.readme?.trim()
          if (readme != null && readme !== '') {
            await cloner.text(`${key}-0`, verdict.docs.page ?? verdict.docs.repository ?? verdict.docs.homepage ?? `package:${verdict.name}`,
              textUtils.cap(readme, limits.readmeChars), { group: verdict.name, role: 'readme', title: `${verdict.name} readme` })
          }
          const start = verdict.docs.homepage ?? (verdict.docs.repository?.startsWith('http') === true ? verdict.docs.repository : undefined)
          let pages = 0
          let docsError: string | undefined = start == null ? 'no homepage or repository page' : undefined
          if (start != null) {
            try {
              const result = await wiring.reader.crawl(start, {
                intent: DOCS_CRAWL_INTENT, maxPages: clamp(state.input.maxPages, limits.maxDocsPages), depth: limits.docsDepth,
                signal: ctx.signal, ...(limits.crawlDelayMs != null ? { delay: limits.crawlDelayMs } : {}),
                ...(ctx.deps.key != null ? { key: ctx.deps.key } : {}),
              })
              for (const [at, page] of result.pages.entries()) {
                await cloner.page(`${key}-d${String(at + 1).padStart(2, '0')}`, page, { group: verdict.name, role: 'docs' })
              }
              pages = result.pages.length
              if (pages === 0) docsError = result.skipped[0]?.reason ?? 'no page read'
            } catch (error) {
              ctx.signal.throwIfAborted()
              log.warn('Package documentation not read', { name: verdict.name, error })
              docsError = (error as Error).message
            }
          }
          const repoDocs = await readRepositoryDocs(verdict, key, cloner, ctx.signal, ctx.deps.key)
          const study = await studyCode(verdict, key, area, cloner, needOf(state.input))
          done = {
            name: verdict.name, readme: readme != null && readme !== '', pages, ...(docsError != null ? { docsError } : {}),
            ...(repoDocs > 0 ? { repoDocs } : {}), ...study,
          }
          await area.write(unit, done)
        }
        count += (done.readme ? 1 : 0) + done.pages + (done.repoDocs ?? 0) + (done.code ?? 0)
      }
      await area.saveStep(PackagesStep.Read, { sources: count })
      return { readAt: stamp(), read: count }
    },
  }

  const screen: Step = {
    step: PackagesStep.Screen,
    skipWhen: async (state, ctx) => state.screenAt != null || await kit.area(ctx.runId).step(PackagesStep.Screen) != null,
    run: async (state, ctx) => {
      const area = kit.area(ctx.runId)
      const counts = await kit.screener(area, purposeOf(state.input)).screen(ctx.signal)
      await area.saveStep(PackagesStep.Screen, counts)
      return { screenAt: stamp(), ...counts }
    },
  }

  const notes: Step = {
    step: PackagesStep.Notes,
    skipWhen: async (state, ctx) => state.notesAt != null || await kit.area(ctx.runId).step(PackagesStep.Notes) != null,
    run: async (state, ctx) => {
      const area = kit.area(ctx.runId)
      const inspected = await area.step<PackagesInspected>(PackagesStep.Inspect)
      const verdicts = await verdictsOf(ctx.runId)
      const gaps: ResearchGap[] = inspected?.unavailable === true ? [{ code: ResearchGapCode.InspectorUnavailable }] : []
      const sections: string[] = []
      const refs: PackageNotesRef[] = []
      const need = needOf(state.input)
      let written = 0

      for (const [index, verdict] of verdicts.entries()) {
        if (verdict.verdict !== PackageVerdictKind.Genuine) {
          gaps.push({ code: ResearchGapCode.NotGenuine, subject: verdict.name, detail: `${verdict.verdict}${verdict.findings[0] != null ? `: ${verdict.findings[0].detail}` : ''}` })
          continue
        }
        const key = keyOf(index)
        const readRecord = await area.read<PackageRead>(`packages/${key}.read.json`)
        if (readRecord?.readme === false) gaps.push({ code: ResearchGapCode.ReadmeMissing, subject: verdict.name })
        if (readRecord?.docsError != null) gaps.push({ code: ResearchGapCode.DocsUnavailable, subject: verdict.name, detail: readRecord.docsError })
        if (readRecord?.thin === true || readRecord?.uncovered === true) {
          const studied = readRecord.thin === true ? ResearchGapCode.DocsThin : ResearchGapCode.NeedUncovered
          gaps.push(readRecord.codeError != null
            ? { code: ResearchGapCode.CodeUnavailable, subject: verdict.name, detail: readRecord.codeError }
            : { code: studied, subject: verdict.name, ...(readRecord.code != null ? { detail: `${readRecord.code} code files read` } : {}) })
        }
        const groupOf = async (): Promise<SourceRecord[]> => (await area.units()).filter(record => record.group === verdict.name)

        const unit = `packages/${key}.notes.json`
        let done = await area.read<PackageNotes>(unit)
        if (done == null) {
          done = await writeNotes(state.input, verdict, key, area, await groupOf())
          await area.write(unit, done)
        }
        // Notes of a need that say their sources lack its API, written without the code: the code is read
        // for the need, screened, and the notes written again — once (`checked`).
        if (need != null && done.notes != null && done.checked !== true) {
          let next: PackageNotes = { ...done, checked: true }
          const studied = (readRecord?.code ?? 0) > 0 || readRecord?.codeError != null
          if (!studied && wiring.code != null && needUtils.lacksApi(await wiring.store.sources.read(done.notes) ?? '')) {
            const study = await studyCode(verdict, key, area, kit.cloner(area), need, true)
            if (study.codeError != null) {
              next = { ...next, restudyError: study.codeError }
            } else if ((study.code ?? 0) > 0) {
              await kit.screener(area, purposeOf(state.input)).screen(ctx.signal)
              next = { ...await writeNotes(state.input, verdict, key, area, await groupOf()), checked: true, restudied: study.code! }
            }
          }
          done = next
          await area.write(unit, done)
        }
        if (done.restudyError != null) gaps.push({ code: ResearchGapCode.CodeUnavailable, subject: verdict.name, detail: done.restudyError })
        if (done.restudied != null) {
          gaps.push({ code: ResearchGapCode.NeedUncovered, subject: verdict.name, detail: `${done.restudied} code files read after the notes lacked the need's API` })
        }
        // A repository documentation page that does not exist is a candidate missed, not a failure.
        gaps.push(...sources.gaps((await groupOf()).filter(record => !(record.role === REPO_DOCS_ROLE && record.status === SourceStatus.Failed))))
        if (done.notes == null) {
          gaps.push({ code: ResearchGapCode.NoSources, subject: verdict.name })
          continue
        }
        if (done.cited === 0) gaps.push({ code: ResearchGapCode.Uncited, subject: verdict.name })
        const text = await wiring.store.sources.read(done.notes) ?? ''
        sections.push(demote(text.trim()))
        const own = state.input.outputs.notesDir != null ? `${state.input.outputs.notesDir.replace(/\/+$/, '')}/${textUtils.segment(verdict.name.replace(/^@/, '').replace('/', '__'))}.md` : undefined
        if (own != null) await wiring.store.outputs.writeDoc(own, text)
        refs.push({ name: verdict.name, doc: own ?? state.input.outputs.doc })
        written++
      }

      const table = [
        '| Package | Verdict | Version | Weekly downloads | Why |',
        '|---|---|---|---|---|',
        ...verdicts.map(verdict => `| ${verdict.name} | ${verdict.verdict} | ${verdict.facts?.latest ?? ''} | ${verdict.downloads ?? ''} | ${(verdict.findings[0]?.detail ?? '').replace(/\|/g, '\\|')}${verdict.lookalikeOf != null && verdict.verdict !== PackageVerdictKind.Genuine ? ` — did you mean ${verdict.lookalikeOf}?` : ''} |`),
      ].join('\n')
      const refused = verdicts.filter(verdict => verdict.verdict !== PackageVerdictKind.Genuine)
      const doc = [
        '# Package research',
        verdicts.length > 0 ? table : 'No package was inspected.',
        ...(refused.length > 0 ? [`Not to be installed: ${refused.map(verdict => verdict.name).join(', ')} — only genuine packages get notes.`] : []),
        ...sections,
      ].join('\n\n') + '\n'
      const output: PackagesOutput = {
        verdicts: verdicts.map(summary), notes: refs, gaps: sources.cap(gaps),
        ...(verdicts.length > 0 ? { doc: state.input.outputs.doc } : {}),
      }
      if (verdicts.length > 0) await wiring.store.outputs.writeDoc(state.input.outputs.doc, doc)
      await area.saveStep(PackagesStep.Notes, { output })
      ctx.report(`notes for ${written} packages`)
      return { notesAt: stamp(), written, output }
    },
  }

  const cleanup: Step = {
    step: PackagesStep.Cleanup,
    skipWhen: async (state, ctx) => state.cleanupAt != null
      || (state.output != null && (await wiring.store.sources.list(kit.area(ctx.runId).prefix)).length === 0),
    run: async (state, ctx) => {
      const area = kit.area(ctx.runId)
      const output = state.output ?? (await area.step<{ output: PackagesOutput }>(PackagesStep.Notes))?.output
        ?? { verdicts: [], notes: [], gaps: [] }
      await ctx.mark({ output })
      await area.clear()
      return { cleanupAt: stamp(), output }
    },
  }

  return makePipeline<PackagesState, ResearchDeps>(packagesSpec, { ...kit.runner, steps: [inspect, read, screen, notes, cleanup] })
}
