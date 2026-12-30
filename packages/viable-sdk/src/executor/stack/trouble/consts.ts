/** How much of one log is read, from its end: a stack is asked again and again, and its newest lines are the ones that matter. */
export const STACK_TROUBLE_LOG_BYTES = 64 * 1024

/** How many entries an answer carries, and how many characters each: they go into a model's prompt. */
export const STACK_TROUBLE_ENTRIES = 20
export const STACK_TROUBLE_CHARS = 400

/** How many calls of an error's trace an entry names. */
export const STACK_TROUBLE_FRAMES = 3

/** What a cut entry ends with. */
export const STACK_TROUBLE_CUT = '…'

/** Whose trouble an entry is: an app's api is `<app>:api`, a call nothing answered the model's. */
export const STACK_TROUBLE_API = ':api'
export const STACK_TROUBLE_MODEL = 'model'

/** The head of a line `@owlmeans/log` writes on a server: `<time> <LEVEL> [<scope>] <message> <data>`. */
export const STACK_LOG_HEAD = /^(\d{4}-\d\d-\d\dT[\d:.]+Z) (DEBUG|INFO|WARN|ERROR)\s+\[([^\]]*)\] (.*)$/

/** The same record in its JSON format. */
export const STACK_LOG_JSON = '{"time":'

/**
 * A line a target prints for the preview's publisher (`TARGET_EVENT_MARKER` of `@owlmeans/viable-log`): the record it
 * repeats stands in the log beside it.
 */
export const STACK_LOG_EVENT = '[owl:event] '

/** The cause of a record's error, the last field of its line: JSON, written as a JSON string. */
export const STACK_LOG_CAUSE = / errorCause=("(?:[^"\\]|\\.)*")$/

/** What a line says only for machines, or anew for every failure alike. */
export const STACK_LOG_NOISE = /\s(?:incidentId|event)=(?:"(?:[^"\\]|\\.)*"|\S+)|\serrorCauseTruncated=true$/g

/** What differs between two lines about the same thing: an id, a time, the number of an attempt. */
export const STACK_LOG_VARIES =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[0-9a-f]{12,}\b|\d{4}-\d\d-\d\dT[\d:.]+Z?|\b(?:id|attempt|attempts)=\S+/gi

/** A call of an error's trace, and one that is not the application's own. */
export const STACK_LOG_FRAME = /^\s+at\s/
export const STACK_LOG_FOREIGN = /node_modules\/|\((?:native|node):|\snative:|\snode:/

/** The first line of an error nobody caught, as the runtime prints it. */
export const STACK_LOG_THROWN = /^(?:error|Uncaught [^:]{1,80}|(?:[A-Z][\w$]{0,80})?(?:Error|Exception)[\w$]{0,40}): \S/

/** What the runtime prints around such an error: the lines of the source, the place in them, its own version. */
export const STACK_LOG_AROUND = /^\s*\d+ \| |^\s*\^\s*$|^Bun v\d/

/** A background job that failed. The queue says it as a warning, for the job may be tried again — and nothing else says it. */
export const STACK_LOG_JOB = 'job.fail'

/** The scope of `@owlmeans/llm`: every model call that failed leaves a line there, whatever the application makes of it. */
export const STACK_LOG_MODEL = 'llm'

/** The reason such a line gives, a JSON string. */
export const STACK_LOG_REASON = / reason=("(?:[^"\\]|\\.)*")/

/** What a test's scripted model answers a call it has no answer for (viable-test-kit's `FAKE_MODEL_UNSCRIPTED`). */
export const STACK_MODEL_REFUSED = /unscripted model call: [^\n]*/

/** A model call that reached nobody: on a stack without a real model none answers while no test runs. */
export const STACK_MODEL_SILENT = /Connection error|ECONNREFUSED|Unable to connect/i
export const STACK_MODEL_SILENT_SAID = 'no model answered the call: '

/** By how much of its text a model call is known: the logger and the error cut the same call at different places. */
export const STACK_MODEL_KEY_CHARS = 200
