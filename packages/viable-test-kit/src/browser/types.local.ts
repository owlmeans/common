import type { TestArtifact } from '@owlmeans/viable-common'
import type { TestBrowserSession, TestConsoleEntry, TestNetworkEntry } from './types.js'

/** The console and network lines a page has produced so far. */
export interface SessionCapture {
  console: () => TestConsoleEntry[]
  network: () => TestNetworkEntry[]
}

/** Writes a failed case's artifacts and records them in the sidecar. */
export interface ArtifactWriter {
  write: (session: TestBrowserSession, name: string, file?: string) => Promise<TestArtifact[]>
}

/** Where a kit call came from. */
export interface CallerHelper {
  /**
   * The file of the first stack frame outside the kit — the test file that registered a case — relative
   * to the cwd; undefined when the stack names none.
   */
  file: () => string | undefined
}
