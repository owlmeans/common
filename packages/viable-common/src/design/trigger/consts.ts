/** Which planning write starts a job (`WorkcardDesignJobTrigger.on`). */
export enum JobTriggerOn {
  /** A person creates a record of the trigger's type. */
  Create = 'create',
  /** A record of the trigger's type moves INTO the trigger's status. */
  Status = 'status',
}

/** A planning record type id as a trigger names it — `app:<entity>`. */
export const JOB_TRIGGER_TYPE = /^app:[a-z0-9]+(?:-[a-z0-9]+)*$/
