/**
 * The size of one port block a test-host run claims: run `k` binds every port of the plan shifted by
 * `k × 1000`. Blocks never share a port the run binds — the preview, test and boot-check ports of one
 * block fall on residues (mod 1000) no other kind of port of any block uses.
 */
export const TARGET_PORT_BLOCK = 1000

/** The highest port a plan may bind. */
export const TARGET_PORT_MAX = 65_535

/** The test stack's api of main at offset 0; each further app adds the app map's api step. */
export const TARGET_TEST_API_PORT = 3200

/** The test stack's worker at offset 0. */
export const TARGET_TEST_WORKER_PORT = 3203

/** The test stack's web of main at offset 0; each further app adds one. */
export const TARGET_TEST_WEB_PORT = 5473

/** The scripted fake model at offset 0. */
export const TARGET_TEST_MODEL_PORT = 3300

/** The IAM mock at offset 0. */
export const TARGET_TEST_IAM_PORT = 3400
