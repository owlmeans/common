/** A terminal colour sequence (`ESC [ … letter`): stripped before a log or a message is read. */
// eslint-disable-next-line no-control-regex
export const ANSI_SEQUENCE = /\u001b\[[0-9;]*[A-Za-z]/g
