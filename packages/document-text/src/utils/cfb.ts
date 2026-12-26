import { DamagedDocumentError } from '../errors.js'
import {
  CFB_ENTRY_BYTES, CFB_HEADER_BYTES, CFB_HEADER_TABLE_SECTORS, CFB_LAST_SECTOR, CFB_MINI_SECTOR_BYTES, CFB_MINI_SECTOR_SHIFT,
  CFB_NO_ENTRY, CFB_ROOT, CFB_SECTOR_SHIFTS, CFB_SIGNATURE, CFB_STORAGE, CFB_STREAM,
} from './cfb/consts.local.js'
import type { CfbEntry, CfbHeader } from './cfb/types.local.js'
import type { CfbUtils } from './cfb/types.js'

export const createCfbUtils = (): CfbUtils => {
  const damaged = (): DamagedDocumentError => new DamagedDocumentError('doc')

  const matches: CfbUtils['matches'] = bytes => CFB_SIGNATURE.every((byte, at) => bytes[at] === byte)

  /** One sector's bytes. The last one may be cut short by the end of the file. */
  const sectorAt = (bytes: Uint8Array, header: { sectorSize: number }, sector: number): Uint8Array => {
    const from = (sector + 1) * header.sectorSize
    if (sector > CFB_LAST_SECTOR || from >= bytes.length) throw damaged()

    return bytes.subarray(from, from + header.sectorSize)
  }

  const numbersOf = (bytes: Uint8Array): number[] => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

    return Array.from({ length: Math.floor(bytes.byteLength / 4) }, (_, at) => view.getUint32(at * 4, true))
  }

  const headerOf = (bytes: Uint8Array): CfbHeader => {
    if (!matches(bytes) || bytes.length < CFB_HEADER_BYTES) throw damaged()
    const view = new DataView(bytes.buffer, bytes.byteOffset, CFB_HEADER_BYTES)
    const shift = view.getUint16(30, true)
    if (!CFB_SECTOR_SHIFTS.includes(shift) || view.getUint16(32, true) !== CFB_MINI_SECTOR_SHIFT) throw damaged()
    const sectorSize = 1 << shift
    const count = view.getUint32(44, true)
    if (count > bytes.length / sectorSize) throw damaged()

    const tableSectors = Array.from({ length: Math.min(count, CFB_HEADER_TABLE_SECTORS) }, (_, at) => view.getUint32(76 + at * 4, true))
    const links = new Set<number>()
    let next = view.getUint32(68, true)
    while (tableSectors.length < count) {
      if (links.has(next)) throw damaged()
      links.add(next)
      const numbers = numbersOf(sectorAt(bytes, { sectorSize }, next))
      tableSectors.push(...numbers.slice(0, Math.min(numbers.length - 1, count - tableSectors.length)))
      next = numbers[numbers.length - 1]!
    }

    return {
      sectorSize, tableSectors,
      directory: view.getUint32(48, true),
      miniCutoff: view.getUint32(56, true),
      miniTable: view.getUint32(60, true),
    }
  }

  /** The sectors of a chain, in order — each named by the table, none twice. */
  const chain = (table: readonly number[], start: number): number[] => {
    const sectors: number[] = []
    const seen = new Set<number>()
    for (let at = start; at <= CFB_LAST_SECTOR; at = table[at]!) {
      if (at >= table.length || seen.has(at)) throw damaged()
      seen.add(at)
      sectors.push(at)
    }

    return sectors
  }

  const entryAt = (bytes: Uint8Array): CfbEntry => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, CFB_ENTRY_BYTES)
    const length = Math.min(Math.max(view.getUint16(64, true) - 2, 0), 62)

    return {
      name: new TextDecoder('utf-16le').decode(bytes.subarray(0, length)),
      type: bytes[66]!,
      left: view.getUint32(68, true), right: view.getUint32(72, true), child: view.getUint32(76, true),
      start: view.getUint32(116, true), size: view.getUint32(120, true),
    }
  }

  /** Every entry id under `entries[root]`, each reached once — the names the root itself holds come first. */
  const membersOf = (entries: readonly CfbEntry[], root: CfbEntry): CfbEntry[] => {
    const seen = new Set<number>()
    const levels: CfbEntry[][] = []
    const storages = [root]
    for (let storage = storages.shift(); storage != null; storage = storages.shift()) {
      const members: CfbEntry[] = []
      const open = [storage.child]
      for (let id = open.pop(); id != null; id = open.pop()) {
        if (id === CFB_NO_ENTRY) continue
        const entry = entries[id]
        if (entry == null || seen.has(id)) throw damaged()
        seen.add(id)
        members.push(entry)
        open.push(entry.left, entry.right)
        if (entry.type === CFB_STORAGE) storages.push(entry)
      }
      levels.push(members)
    }

    return levels[0] ?? []
  }

  const open: CfbUtils['open'] = bytes => {
    const header = headerOf(bytes)
    const table = header.tableSectors.flatMap(sector => numbersOf(sectorAt(bytes, header, sector)))
    const join = (sectors: readonly number[]): Uint8Array =>
      new Uint8Array(Buffer.concat(sectors.map(sector => sectorAt(bytes, header, sector))))

    const directory = join(chain(table, header.directory))
    const entries = Array.from({ length: Math.floor(directory.length / CFB_ENTRY_BYTES) }, (_, at) =>
      entryAt(directory.subarray(at * CFB_ENTRY_BYTES, (at + 1) * CFB_ENTRY_BYTES)))
    const root = entries.find(entry => entry.type === CFB_ROOT)
    if (root == null) throw damaged()
    const members = membersOf(entries, root)

    const miniTable = numbersOf(join(chain(table, header.miniTable)))
    const miniSectors = chain(table, root.start)

    const miniAt = (sector: number): Uint8Array => {
      const from = sector * CFB_MINI_SECTOR_BYTES
      const holder = miniSectors[Math.floor(from / header.sectorSize)]
      if (holder == null) throw damaged()
      const offset = from % header.sectorSize

      return sectorAt(bytes, header, holder).subarray(offset, offset + CFB_MINI_SECTOR_BYTES)
    }

    return {
      names: new Set(members.map(entry => entry.name)),
      head: (name, max) => {
        const entry = members.find(member => member.name === name && member.type === CFB_STREAM)
        if (entry == null) return undefined
        const mini = entry.size < header.miniCutoff
        const wanted = Math.min(max, entry.size)
        // The whole chain is walked whatever is wanted of it: one that never ends is found here.
        const sectors = entry.size === 0 ? [] : chain(mini ? miniTable : table, entry.start)
          .slice(0, Math.ceil(wanted / (mini ? CFB_MINI_SECTOR_BYTES : header.sectorSize)))
        const read = Buffer.concat(sectors.map(sector => mini ? miniAt(sector) : sectorAt(bytes, header, sector)))

        return new Uint8Array(read.subarray(0, wanted))
      },
    }
  }

  return { matches, open }
}

export const cfbUtils = createCfbUtils()
