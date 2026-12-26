export interface CfbHeader {
  sectorSize: number
  directory: number
  miniCutoff: number
  miniTable: number
  /** The sectors of the allocation table, in order. */
  tableSectors: number[]
}

export interface CfbEntry {
  name: string
  type: number
  left: number
  right: number
  child: number
  start: number
  size: number
}
