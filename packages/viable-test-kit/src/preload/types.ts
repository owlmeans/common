import type { TestLevel } from '@owlmeans/viable-common'
import type { TestKit } from '../kit/types.js'
import type { FakeModel } from '../model/types.js'

/** The model a preload settled on, and how it is let go. */
export interface PreloadModel {
  handle: FakeModel
  /** Set when this process serves the fake. */
  stop?: () => Promise<void>
}

/** What a level's preload does before any test file loads. */
export interface PreloadHelper {
  /**
   * Read the level's environment; serve the fake model on `VIABLE_MODEL_URL`'s port (or a free port,
   * then set `VIABLE_MODEL_URL` / `VIABLE_MODEL_KEY` for the code under test), reach it through its
   * control API when another process serves the port, or take the relay; seat the kit; fail every test
   * that left an unscripted model call; close everything after the run. For e2e, prepare the
   * artifacts directory.
   */
  install: (level: TestLevel) => Promise<TestKit>
  /** The model a level's environment gives — the part of `install` that settles the model. */
  model: (url: string | undefined, key: string | undefined) => Promise<PreloadModel>
}
