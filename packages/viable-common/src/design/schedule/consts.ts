/**
 * The SHAPE of a five-field cron pattern — five space-separated fields of digits, names and the cron
 * operators — for the closed design schema. The values themselves are checked by
 * `jobScheduleHelper.isCron`, which a regular expression cannot do readably.
 */
export const CRON_SHAPE = '^[0-9A-Za-z*?,/-]+( [0-9A-Za-z*?,/-]+){4}$'
