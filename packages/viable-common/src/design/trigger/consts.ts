/** Which committed write starts a job (`WorkcardDesignJobTrigger.on`). */
export enum JobTriggerOn {
  /** A record of the trigger's type is created. */
  Create = 'create',
  /** A record of the trigger's type moves INTO the trigger's status. */
  Status = 'status',
  /** A planning document of the trigger's type gets a new revision of its body. */
  Revision = 'revision',
}

/**
 * A record type id as a trigger names it — a planning schema `app:<entity>` (a card, a container or a
 * document the planning mount stores) or the target's own record resource alias `<entity>`.
 */
export const JOB_TRIGGER_TYPE = /^(?:app:)?[a-z0-9]+(?:-[a-z0-9]+)*$/
