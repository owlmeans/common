/** What a work status admits — one row of the helper's exhaustive status table. */
export interface ViableWorkStatusTraits {
  /**
   * A run works on the card: a design run (`in-design`), a development (`in-progress`), a Fix gaps run (`fixing-gaps`)
   * or a test run (`in-testing`).
   */
  running: boolean
  /** The design stage: in design, its design failed, or designed and waiting. */
  designStage: boolean
  /** The browser-test stage: built and waiting for its tests (`developed`), or a test run working (`in-testing`). */
  testStage: boolean
  /** A failed run, of either stage. */
  failed: boolean
  /** A person may delete the card. */
  deletable: boolean
  /** A person may change the card's type. */
  retypable: boolean
  /** A person may select the card for Run together or Group. */
  selectable: boolean
  /** A person may change the card's title and description. */
  textEditable: boolean
}
