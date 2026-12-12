/**
 * When a card's files and links are read, and what is kept of them — the one sentence the card-file tools'
 * descriptions (and the listings') carry.
 */
export const CARD_FILES_READ = 'Nothing is read and nothing is spent now: the files — with the links, "search'
  + ' online" requests and npm packages of the card\'s text — are read when the card STARTS, and disposed of once'
  + ' it completes; only the card\'s own web assets and its Markdown documents are kept.'

/** When a request's files are read, and what is kept of them. */
export const REQUEST_FILES_READ = 'The files are read when the platform reads the words — screenshots are shown to'
  + ' its coding agent — and disposed of once the change finishes (files that went with filed cards, once those'
  + ' cards complete); only web assets the change places in the application are kept.'

/** When a steering message's files are read, and what is kept of them. */
export const STEER_FILES_READ = 'The files are disposed of once the change finishes; only web assets it places in the'
  + ' application are kept.'

/** What the batch tools say on a platform older than the batch routes (a write adds that nothing was sent). */
export const BATCHES_UNSUPPORTED = 'This platform does not take files for a card, a request or a steering message yet'
  + ' (it is older than them).'

/** What a batch write adds to {@link BATCHES_UNSUPPORTED}. */
export const NOTHING_SENT = 'Nothing was sent.'

/** The `paths` input of every batch upload tool, described for the model. */
export const BATCH_PATHS_INPUT = 'Files and folders on this machine — absolute, or relative to the project directory. A'
  + ' folder is sent with every file under it, its own name kept as the first segment; links are never followed.'

/** Where a card's batch stands, in words. A state this table does not know is shown as it is. */
export const BATCH_STATE_PHRASES: Readonly<Record<string, string>> = Object.freeze({
  open: 'taking files — nothing is read until the card starts',
  sealed: 'closed for files — read when the card starts',
  analysing: 'the platform is reading the files and links now',
  ready: 'read — the card\'s documents and web assets are in place',
  disposed: 'used — the originals were disposed of after the card completed; its documents and web assets stay',
  failed: 'reading the files failed — the card\'s next start reads them again',
})
