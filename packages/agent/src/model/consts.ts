/** How many times `onIdle` may re-ask a run that would end (`AgentOptions.idleNudges`), by default. */
export const AGENT_IDLE_NUDGES = 3

/** The outcome note of a run that ended on its deadline (`AgentOptions.deadlineAt`). */
export const AGENT_EXPIRED_NOTE = 'The run reached its deadline.'

/** The answer to a tool call of an answer that arrived after the run's deadline: nothing it asks for starts. */
export const AGENT_EXPIRED_TOOL_RESULT = 'not run — the run reached its deadline'
