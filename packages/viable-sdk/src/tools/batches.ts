import { uploadPolicyHelper } from '@owlmeans/upload'
import {
  MATERIAL_USABLE_STATUSES, MATERIALS_BATCH_LIMITS, MATERIALS_BATCH_POLICIES, MaterialsBatchState,
} from '@owlmeans/viable-common'
import { MATERIAL_DESCRIPTION_CUT, MATERIALS_UPLOAD_CONCURRENCY } from './consts.local.js'
import { materialsToolHelper } from './materials.js'
import { refusalHelper } from './refusal.js'
import { BATCH_STATE_PHRASES, CARD_FILES_READ } from './batches/consts.js'
import type { BatchesToolHelper } from './batches/types.js'
import type { MaterialOutcome } from './materials/types.js'

export const createBatchesToolHelper = (): BatchesToolHelper => {
  const prepare: BatchesToolHelper['prepare'] = async (paths, base, kind) => {
    const { inputs, unreadable } = await materialsToolHelper.inputsOf(paths, base)
    const checked = materialsToolHelper.precheck(inputs, MATERIALS_BATCH_POLICIES[kind])

    return { admitted: checked.admitted, before: [...unreadable, ...checked.refused] }
  }

  const send: BatchesToolHelper['send'] = async (deps, batchId, inputs) => {
    const batches = deps.api.batches
    if (batches == null) {
      return { files: [], sealed: false, error: 'this connector cannot send files into a batch' }
    }
    let files: MaterialOutcome[]
    try {
      const results = await batches.upload(batchId, inputs, { concurrency: MATERIALS_UPLOAD_CONCURRENCY })
      files = results.flatMap(result => materialsToolHelper.outcomesOf(result, inputs[result.index]))
    } catch (e) {
      // The session read before the first file failed: nothing was sent.
      deps.log(`batch upload of ${batchId} failed: ${refusalHelper.refusalMessage(e)}`)
      files = inputs.map(input => ({
        path: input.path, status: 'failed', reason: refusalHelper.refusalMessage(e),
        ...(input.size != null ? { size: input.size } : {}),
      }))
    }

    // Sealed whatever arrived: a batch left open is read at its owner's start all the same, but a seal says
    // the files are complete — and a refused one is what the person must hear about.
    try {
      await batches.seal(batchId)

      return { files, sealed: true }
    } catch (e) {
      deps.log(`batch seal of ${batchId} refused: ${refusalHelper.refusalMessage(e)}`)

      return { files, sealed: false, error: refusalHelper.refusalPhrase(e) }
    }
  }

  const renderOutcomes: BatchesToolHelper['renderOutcomes'] = (kind, outcomes) =>
    materialsToolHelper.renderOutcomes(outcomes, MATERIALS_BATCH_LIMITS[kind])

  const renderBatch: BatchesToolHelper['renderBatch'] = (owner, view) => {
    if (view == null) {
      return `Card ${owner} carries no files, and its text is not marked to be read for links.\n${CARD_FILES_READ}`
    }
    const limits = MATERIALS_BATCH_LIMITS[view.kind]
    const usable = view.entries.filter(entry => MATERIAL_USABLE_STATUSES.includes(entry.status))
    const lines = [
      `files of card ${owner}: ${usable.length} usable${view.rejected > 0 ? `, ${view.rejected} rejected` : ''} · ${view.state}`,
      ...view.entries.map(entry => {
        const description = entry.description != null && entry.description !== ''
          ? ` — ${entry.description.length > MATERIAL_DESCRIPTION_CUT ? `${entry.description.slice(0, MATERIAL_DESCRIPTION_CUT - 1)}…` : entry.description}`
          : ''

        return `  ${entry.path} · ${entry.purpose ?? 'not classified yet'} · ${entry.status}`
          + (entry.reason != null ? ` (${materialsToolHelper.reasonPhrase(entry.reason, limits)})` : '')
          + (entry.placedAt != null ? ` · at ${entry.placedAt}` : '')
          + description
      }),
      `state: ${BATCH_STATE_PHRASES[view.state] ?? view.state}`,
      view.readReferences
        ? 'its text: read for links, "search online" requests and npm packages when the card starts'
        : 'its text: not read for links',
    ]
    if (view.links != null && view.links.links > 0) {
      lines.push(`fetched for links: ${view.links.files} file(s) from ${view.links.links} link(s)`
        + `${view.links.rejected > 0 ? `, ${view.links.rejected} refused` : ''}`)
    }
    if (view.lastError != null && view.lastError !== '') {
      lines.push(`error: ${refusalHelper.refusalPhrase(view.lastError)}`)
    }
    lines.push(...materialsToolHelper.renderReferences(view.ledger, view.generated))
    lines.push(view.state === MaterialsBatchState.Disposed
      ? `disposed${view.disposedAt != null ? ` at ${view.disposedAt}` : ''}: only the card's web assets and Markdown documents were kept.`
      : view.state === MaterialsBatchState.Ready
        ? `read${view.analysedAt != null ? ` at ${view.analysedAt}` : ''}; the originals are disposed of once the card completes.`
        : view.state === MaterialsBatchState.Analysing
          ? 'the originals are disposed of once the card completes.'
          : CARD_FILES_READ)

    return lines.join('\n')
  }

  const pathOf: BatchesToolHelper['pathOf'] = path => {
    const normalized = uploadPolicyHelper.path(path.trim())

    return normalized.ok ? normalized.path : path.trim()
  }

  const fileOf: BatchesToolHelper['fileOf'] = (session, path) => {
    const wanted = pathOf(path)

    return session.files.find(file => file.path === wanted && file.status === 'accepted')
      ?? session.files.find(file => file.path === wanted)
      ?? null
  }

  return { prepare, send, renderOutcomes, renderBatch, pathOf, fileOf }
}

export const batchesToolHelper = createBatchesToolHelper()
