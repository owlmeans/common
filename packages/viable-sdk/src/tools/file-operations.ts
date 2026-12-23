import { memoHelper } from '@owlmeans/context'
import { ResilientError } from '@owlmeans/error'
import {
  CONNECT_FILE_OPERATION_WAIT_SEC, FileOperationKind, FileWriteBuild, FileWriteState,
  type ConnectFileOperation, type ConnectFileWritten,
} from '@owlmeans/viable-common'
import { FILE_OPERATION_HOP_MARGIN_MS } from '../api/consts.local.js'
import type { ConnectorApi } from '../types.js'
import { cardsToolHelper } from './cards.js'
import { refusalHelper } from './refusal.js'
import {
  FILE_BUILD_FAILED_UNSAID, FILE_OPERATION_ANSWER_MS, FILE_OPERATION_FAST_MS, FILE_OPERATION_PAUSE_MS,
  FILE_OPERATION_SETTLED, FILE_OPERATION_STATUS_TOOL, FILE_OPERATIONS_UNSUPPORTED,
} from './file-operations/consts.js'
import type { FileOperationClock, FileOperationsOptions, FileOperationsTool } from './file-operations/types.js'
import type { ToolResult } from './types.js'

export const makeFileOperationsTool = (api: ConnectorApi, opts: FileOperationsOptions = {}): FileOperationsTool => {
  const clock: FileOperationClock = opts.clock ?? {
    now: () => Date.now(),
    pause: async ms => { await new Promise<void>(resolve => { setTimeout(resolve, ms) }) },
  }
  const boundMs = opts.boundMs ?? FILE_OPERATION_ANSWER_MS
  const files = api.files
  // An implementation of the interface written before the members (a host's own, compiled against an
  // older SDK) has none of them: it is answered by the released routes, exactly as before.
  let supported: boolean | null = typeof files.write === 'function' && typeof files.removal === 'function'
    && typeof files.operation === 'function' ? null : false

  const isDelete = (kind: FileOperationKind | undefined): boolean => kind === FileOperationKind.Delete

  const doneWord = (kind: FileOperationKind | undefined): string => isDelete(kind) ? 'Deleted' : 'Wrote'

  /** What a change did to the preview: rebuilt, or the build's failure and what still serves — the released words. */
  const rebuildNote = (buildWarning: string | undefined): string => buildWarning != null && buildWarning !== ''
    ? ` The preview rebuild FAILED, so the preview still serves the last version that built: ${refusalHelper.refusalPhrase(buildWarning)}`
    : ' The preview was rebuilt.'

  /** The exact read that follows an operation on — the project named, since a URL-configured host keeps no attachment. */
  const statusCall = (projectId: string, operation: string): string =>
    `${FILE_OPERATION_STATUS_TOOL} ${JSON.stringify({ projectId, operation, wait: CONNECT_FILE_OPERATION_WAIT_SEC })}`

  /** The released save's and delete's answer — text and structure byte for byte. */
  const writtenResult = (kind: FileOperationKind, projectId: string, written: ConnectFileWritten): ToolResult => ({
    text: `${doneWord(kind)} ${written.path}.${rebuildNote(written.buildWarning)}`,
    structured: { projectId, ...(written as unknown as Record<string, unknown>) },
  })

  /** A saved operation answered exactly as the released route answers the same change. */
  const savedResult = (kind: FileOperationKind, projectId: string, path: string, op: ConnectFileOperation): ToolResult => {
    const warning = op.buildWarning != null && op.buildWarning !== ''
      ? op.buildWarning
      : op.build === FileWriteBuild.Failed ? FILE_BUILD_FAILED_UNSAID : undefined

    return writtenResult(kind, projectId, { path: op.path ?? path, ...(warning != null ? { buildWarning: warning } : {}) })
  }

  /** A running or lost operation: where it stands and the id it is read on by. */
  const operationView = (projectId: string, path: string, op: ConnectFileOperation): Record<string, unknown> => ({
    projectId, path, operation: op.operation, state: op.state, ...(op.written != null ? { written: op.written } : {}),
  })

  /** The typed refusal a failed operation carries, rebuilt as the class the released route would have thrown. */
  const refusalOf = (error: string): ResilientError => ResilientError.ensure(error)

  const unexplained = (kind: FileOperationKind | undefined, path: string): string => isDelete(kind)
    ? `Not deleted: the platform could not delete ${path} and gave no reason — the file is unchanged.`
    : `Not written: the platform could not write ${path} and gave no reason — the file is unchanged.`

  const runningText = (kind: FileOperationKind, projectId: string, path: string, op: ConnectFileOperation): string => {
    const call = statusCall(projectId, op.operation)
    if (op.written === true) return `${doneWord(kind)} ${path}. The preview is still rebuilding — ${call} tells how it ended.`

    return isDelete(kind)
      ? `The delete of ${path} is accepted but not done yet. Do not delete it again — ${call} tells how it ended.`
      : `${path} is accepted but not written yet: the platform is still checking and writing it. Do not write it`
        + ` again — ${call} tells how it ended.`
  }

  const lostText = (kind: FileOperationKind | undefined, path: string, op: ConnectFileOperation): string => {
    if (op.written === true) {
      return isDelete(kind)
        ? `Deleted ${path}, but the platform lost track of the preview rebuild that followed, so how it ended is`
          + ' unknown — project_status shows the preview as it stands.'
        : `Wrote ${path}, but the platform lost track of the preview rebuild that followed, so how it ended is`
          + ' unknown — read_file shows what is stored, and project_status the preview as it stands.'
    }

    return isDelete(kind)
      ? `The platform lost track of this delete before it finished, so whether ${path} is gone is unknown:`
        + ' list_files shows whether it is still there. Delete it again only if it is.'
      : `The platform lost track of this write before it finished, so whether ${path} was written is unknown:`
        + ' read_file shows what is stored. Write it again only if it does not hold the new content.'
  }

  /**
   * Held reads of a started operation until it settles or the bound would be passed. Every read is
   * planned to END inside the bound — its hold plus the hop margin its HTTP deadline adds — so the
   * answer is never later than `boundMs` after `begun`, whatever the platform or the line does. A read
   * that fails is a read with no news: the last state known stands, and the failure is said with it.
   */
  const follow = async (
    projectId: string, started: ConnectFileOperation, begun: number,
  ): Promise<{ op: ConnectFileOperation, failure: unknown }> => {
    const deadline = begun + boundMs
    let op = started
    let failure: unknown = null
    while (!FILE_OPERATION_SETTLED.has(op.state)) {
      const room = deadline - clock.now() - FILE_OPERATION_HOP_MARGIN_MS
      if (room < 0) break
      const wait = Math.min(CONNECT_FILE_OPERATION_WAIT_SEC, Math.floor(room / 1000))
      const asked = clock.now()
      try {
        op = await files.operation!(projectId, started.operation, { wait })
        failure = null
      } catch (error) {
        failure = error
      }
      if (!FILE_OPERATION_SETTLED.has(op.state) && clock.now() - asked < FILE_OPERATION_FAST_MS) {
        await clock.pause(FILE_OPERATION_PAUSE_MS)
      }
    }

    return { op, failure }
  }

  /** The tool's answer for a followed operation; a refusal is thrown for the tool boundary to phrase. */
  const followedResult = (
    kind: FileOperationKind, projectId: string, path: string, op: ConnectFileOperation, failure: unknown,
  ): ToolResult => {
    const named = op.path ?? path
    switch (op.state) {
      case FileWriteState.Saved:
        return savedResult(kind, projectId, path, op)
      case FileWriteState.Failed:
        if (op.error != null && op.error !== '') throw refusalOf(op.error)

        return { text: `${unexplained(kind, named)} ${isDelete(kind) ? 'Delete' : 'Write'} it again.`, isError: true }
      case FileWriteState.Lost:
      case FileWriteState.Expired:
        // Expired right after a start cannot normally happen: no record either way, so it is said as lost.
        return { text: lostText(kind, named, op), structured: operationView(projectId, named, op) }
      default: {
        const read = failure != null ? ` Its last status read failed: ${refusalHelper.refusalPhrase(failure)}` : ''

        return { text: `${runningText(kind, projectId, named, op)}${read}`, structured: operationView(projectId, named, op) }
      }
    }
  }

  /** Start one change, then follow it — or, on a platform without the start routes, the released route. */
  const change = async (
    kind: FileOperationKind, projectId: string, path: string,
    start: () => Promise<ConnectFileOperation>, released: () => Promise<ConnectFileWritten>,
  ): Promise<ToolResult> => {
    const begun = clock.now()
    if (supported === false) return writtenResult(kind, projectId, await released())
    let started: ConnectFileOperation
    try {
      started = await start()
      supported = true
    } catch (error) {
      if (!cardsToolHelper.routeMissing(error)) throw error
      // An older platform: the released route, with exactly the same arguments, from now on.
      supported = false

      return writtenResult(kind, projectId, await released())
    }
    const { op, failure } = await follow(projectId, started, begun)

    return followedResult(kind, projectId, path, op, failure)
  }

  const write: FileOperationsTool['write'] = async (projectId, path, content) => await change(
    FileOperationKind.Write, projectId, path,
    async () => await files.write!(projectId, path, content),
    async () => await files.save(projectId, path, content),
  )

  const remove: FileOperationsTool['remove'] = async (projectId, path) => await change(
    FileOperationKind.Delete, projectId, path,
    async () => await files.removal!(projectId, path),
    async () => await files.remove(projectId, path),
  )

  const statusText = (projectId: string, op: ConnectFileOperation): string => {
    const path = op.path ?? 'the file'
    const call = statusCall(projectId, op.operation)
    switch (op.state) {
      case FileWriteState.Queued:
        return `The ${isDelete(op.kind) ? 'delete' : 'write'} of ${path} is queued: the platform has not started it yet.`
          + ` Read again — ${call} — and do not start it again.`
      case FileWriteState.Writing:
        return isDelete(op.kind)
          ? `${path} is being deleted. Read again — ${call}.`
          : `${path} is being checked and written. Read again — ${call}.`
      case FileWriteState.Building:
        return `${doneWord(op.kind)} ${path}; the preview is rebuilding. Read again — ${call} — to see how the rebuild ends.`
      case FileWriteState.Saved:
        return savedResult(op.kind ?? FileOperationKind.Write, projectId, path, op).text
      case FileWriteState.Failed: {
        if (op.error == null || op.error === '') return unexplained(op.kind, path)
        const refusal = refusalOf(op.error)

        return `${isDelete(op.kind) ? 'Not deleted' : 'Not written'}: ${refusalHelper.personRefusalPhrase(refusal) ?? refusalHelper.refusalPhrase(refusal)}`
      }
      case FileWriteState.Lost:
        return lostText(op.kind, path, op)
      case FileWriteState.Expired:
        return 'No record of this operation is kept — read the file to see what is stored (read_file).'
      default:
        return `The operation is ${String(op.state)}. Read again — ${call}.`
    }
  }

  const status: FileOperationsTool['status'] = async (projectId, operation, wait) => {
    if (typeof files.operation !== 'function') return { text: FILE_OPERATIONS_UNSUPPORTED, isError: true }
    let op: ConnectFileOperation
    try {
      op = await files.operation(projectId, operation, wait != null ? { wait } : undefined)
    } catch (error) {
      if (cardsToolHelper.routeMissing(error)) return { text: FILE_OPERATIONS_UNSUPPORTED, isError: true }
      throw error
    }

    return { text: statusText(projectId, op), structured: { projectId, ...op } }
  }

  return { write, remove, status, supported: () => supported }
}

/** The file operations of one connector API — one per API, so a missing start route is asked once. */
export const fileOperationsToolOf = memoHelper.oncePer((api: ConnectorApi) => makeFileOperationsTool(api))
