import { workPresenters } from '../work/presenters.js'
import { presentReadHelper as read } from './read.js'
import type { MaterialsPresentHelper } from './types.js'

export const createMaterialsPresentHelper = (): MaterialsPresentHelper => {
  const outcome = (value: Record<string, unknown>) => read.compact({
    path: read.text(value.path),
    status: read.text(value.status, 'unknown'),
    reason: read.maybeText(value.reason),
    from: read.maybeText(value.from),
  })

  // A created project always carries its status: the status presenter's own refusal is a defect.
  const created: MaterialsPresentHelper['created'] = (structured, args) => {
    const result = read.record(structured)

    return {
      ...workPresenters.projectStatus(result, args),
      files: read.records(result.files).map(outcome),
      pending: read.flag(result.pending),
      sealed: read.flag(result.sealed),
    }
  }

  const references = (value: unknown): Record<string, unknown> | undefined => {
    if (value == null || typeof value !== 'object') return undefined
    const ledger = read.record(value)

    return {
      links: read.records(ledger.links).map(link => read.compact({
        url: read.text(link.url),
        status: read.text(link.status, 'unknown'),
        reason: read.maybeText(link.reason),
        folder: read.maybeText(link.folder),
        files: read.maybeCount(link.files),
        docs: Array.isArray(link.docs) ? link.docs.filter((doc): doc is string => typeof doc === 'string') : undefined,
      })),
      research: read.records(ledger.research).map(one => read.compact({
        query: read.text(one.query),
        status: read.text(one.status, 'unknown'),
        reason: read.maybeText(one.reason),
        doc: read.maybeText(one.doc),
        sources: read.maybeCount(one.sources),
        gap: read.maybeText(one.gap),
      })),
      packages: read.records(ledger.packages).map(one => read.compact({
        name: read.text(one.name),
        status: read.text(one.status, 'unknown'),
        verdict: read.maybeText(one.verdict),
        lookalikeOf: read.maybeText(one.lookalikeOf),
        reason: read.maybeText(one.reason),
      })),
    }
  }

  const entry = (value: Record<string, unknown>) => read.compact({
    path: read.text(value.path),
    name: read.text(value.name),
    size: read.count(value.size),
    status: read.text(value.status, 'unknown'),
    kind: read.maybeText(value.kind),
    purpose: read.maybeText(value.purpose),
    description: read.maybeText(value.description),
    reason: read.maybeText(value.reason),
    placedAt: read.maybeText(value.placedAt),
    from: read.maybeText(value.from),
  })

  const generated = (value: unknown) => Array.isArray(value)
    ? read.records(value).map(doc => ({
      path: read.text(doc.path), title: read.text(doc.title), kind: read.text(doc.kind, 'unknown'),
    }))
    : undefined

  const catalogue = read.total((structured, args) => read.compact({
    projectId: read.project(structured, args),
    state: read.textOrNull(structured.state),
    files: read.count(structured.files),
    rejected: read.count(structured.rejected),
    lastError: read.warning(structured.lastError),
    entries: read.records(structured.entries).map(entry),
    references: references(structured.references),
    generated: generated(structured.generated),
  }))

  /** A card's batch: where it stands and what it holds — never its ids, owner or scope. */
  const batch = (value: unknown): Record<string, unknown> | null => {
    const view = read.recordOrNull(value)
    if (view == null) return null

    return read.compact({
      state: read.text(view.state, 'unknown'),
      readReferences: read.flag(view.readReferences),
      files: read.count(view.files),
      rejected: read.count(view.rejected),
      analysedAt: read.maybeText(view.analysedAt),
      disposedAt: read.maybeText(view.disposedAt),
      lastError: read.warning(view.lastError),
      entries: read.records(view.entries).map(entry),
      references: references(view.ledger),
      generated: generated(view.generated),
    })
  }

  const cardOf = (value: unknown) => {
    const card = read.record(value)

    return read.compact({ id: read.text(card.id), code: read.maybeText(card.code) })
  }

  const cardMaterials = read.total((structured, args) => ({
    projectId: read.project(structured, args),
    card: cardOf(structured.card),
    batch: batch(structured.batch),
  }))

  const cardFiles = read.total((structured, args) => ({
    ...cardMaterials(structured, args),
    files: read.records(structured.files).map(outcome),
    pending: read.flag(structured.pending),
    sealed: read.flag(structured.sealed),
  }))

  const cardFileRemoved = read.total((structured, args) => ({
    ...cardMaterials(structured, args),
    removed: read.text(structured.removed),
  }))

  // A request always answers its project status: the status presenter's own refusal is a defect.
  const requestWithFiles: MaterialsPresentHelper['requestWithFiles'] = (structured, args) => ({
    ...workPresenters.requestStatus(structured, args),
    files: read.records(read.record(structured).files).map(outcome),
  })

  const steerWithFiles = read.total((structured, args) => ({
    ...workPresenters.steer(structured, args),
    files: read.records(structured.files).map(outcome),
    pending: read.flag(structured.pending),
  }))

  const text = read.total((structured, args) => ({
    projectId: read.project(structured, args),
    path: read.text(structured.path, read.text(args.path)),
    source: read.textOrNull(structured.source),
    length: read.count(structured.length),
    truncated: read.flag(structured.truncated),
  }))

  return { created, catalogue, text, cardMaterials, cardFiles, cardFileRemoved, requestWithFiles, steerWithFiles }
}

export const materialsPresentHelper = createMaterialsPresentHelper()
