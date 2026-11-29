/** SPDX license expressions against an allow list. Pure. */
export interface PackageLicenseHelper {
  /**
   * Whether `expression` admits use under the allowed ids (case-insensitive; a trailing `+` is the
   * same license): `OR` takes either side, `AND` needs both, parentheses group. A `WITH` exception,
   * an unknown id, `UNLICENSED`, `SEE LICENSE IN …`, an empty or malformed expression are refused.
   * Default list `DEFAULT_ALLOWED_LICENSES`.
   */
  allows: (expression: string | undefined, allowed?: readonly string[]) => boolean
}
