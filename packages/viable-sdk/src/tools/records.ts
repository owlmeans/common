import { recordHelper, RecordKind, EntityKind, type ConnectCardFlowRun, type RecordIndexEntry } from '@owlmeans/viable-common'
import { refusalHelper } from './refusal.js'
import { FLOW_STEPS_MAX, RECORD_KIND_WORDS, RECORD_LISTS } from './records/consts.js'
import type { RecordsToolHelper } from './records/types.js'

export const createRecordsToolHelper = (): RecordsToolHelper => {
  const routesOf: RecordsToolHelper['routesOf'] = api => api.records ?? null

  const keyOf: RecordsToolHelper['keyOf'] = content => {
    const name = content.title ?? content.name

    return typeof name === 'string' ? recordHelper.keyOf(name) : ''
  }

  const contentOf: RecordsToolHelper['contentOf'] = (kind, content) => ({
    ...Object.fromEntries(RECORD_LISTS[kind].map(name => [name, []])),
    ...(kind === RecordKind.Entity ? { kind: EntityKind.Record, description: '' } : {}),
    ...(kind === RecordKind.Test ? { covers: {} } : {}),
    ...content,
  })

  const absent: RecordsToolHelper['absent'] = error => refusalHelper.refusalMessage(error).includes('viable-project:story:not-found:')

  const lineOf = (entry: RecordIndexEntry): string =>
    `  ${entry.key} · ${entry.title} · ${entry.state}${entry.hint != null ? ` — ${entry.hint}` : ''}`

  const renderList: RecordsToolHelper['renderList'] = (view, kind) => {
    if (view.items.length === 0) {
      return `No ${kind != null ? `${kind} ` : ''}records yet. They are written while cards are designed, developed and tested; save_record adds one.`
    }

    return RECORD_KIND_WORDS.flatMap(word => {
      const entries = view.items.filter(entry => entry.kind === word)

      return entries.length === 0 ? [] : [`${word} (${entries.length}):`, ...entries.map(lineOf)]
    }).join('\n')
  }

  const renderRecord: RecordsToolHelper['renderRecord'] = view => [
    `${view.kind} ${view.key} — ${recordHelper.titleOf(view.record)} · ${view.record.state}`,
    `seq ${view.seq} (save_record names it) · revision ${view.revision}${view.cards.length > 0 ? ` · used by ${view.cards.join(', ')}` : ''}`,
    JSON.stringify(view.record, null, 2),
  ].join('\n')

  const renderSaved: RecordsToolHelper['renderSaved'] = (kind, key, saved, created) => {
    if (saved.saved && saved.record != null) return `${created ? 'Added' : 'Saved'}.\n${renderRecord(saved.record)}`
    if (saved.record == null) return `Nothing was written: there is no ${kind} "${key}" any more. Leave seq out to add it again.`

    return `Nothing was written: ${created ? `there is a ${kind} "${key}" already` : 'somebody else changed the record since you read it'}.`
      + ` Put your change into it as it stands now and save with its seq.\n${renderRecord(saved.record)}`
  }

  const stepsOf = (names: readonly string[]): string => {
    const more = names.length - FLOW_STEPS_MAX

    return more > 0 ? `${names.slice(0, FLOW_STEPS_MAX).join(', ')} +${more} more` : names.join(', ')
  }

  const runLines = (run: ConnectCardFlowRun): string[] => [
    `${run.parent != null ? '  part ' : ''}${run.flow}${run.app != null ? ` (${run.app})` : ''} · ${run.status} · started ${run.startedAt}`,
    ...(run.completed.length > 0 ? [`    done: ${stepsOf(run.completed)}`] : []),
    ...(run.failedAt != null ? [`    failed at: ${run.failedAt}`] : run.current != null ? [`    at: ${run.current}`] : []),
    ...(run.question != null ? ['    waits for an answer: next_question reads it'] : []),
    ...(run.pending.length > 0 ? [`    ahead: ${stepsOf(run.pending.filter(step => step !== run.current))}`] : []),
  ]

  const renderFlow: RecordsToolHelper['renderFlow'] = (code, flow) => flow.runs.length === 0
    ? `${code} has not been run yet.`
    : [`Runs of ${code}, oldest first:`, ...flow.runs.flatMap(runLines)].join('\n')

  return { routesOf, keyOf, contentOf, absent, renderList, renderRecord, renderSaved, renderFlow }
}

export const recordsToolHelper = createRecordsToolHelper()
