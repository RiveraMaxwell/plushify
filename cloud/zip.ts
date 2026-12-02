/**
 * Minimal ZIP reader: central directory + local headers, methods 0 (stored) and 8 (deflate).
 * node:zlib only — the VPS server must not carry npm dependencies (design §6).
 * Deliberately not a general ZIP library: no ZIP64, no encryption, no multi-disk, because the only
 * input is a Riverify archive produced by fflate on the client.
 */
import { inflateRawSync } from 'node:zlib'
import { fail } from './errors.ts'

const SIG_EOCD = 0x06054b50
const SIG_CENTRAL = 0x02014b50
const SIG_LOCAL = 0x04034b50

export interface ZipLimits {
  maxEntries: number
  maxUncompressed: number
  maxRatio: number
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    table[index] = value >>> 0
  }
  return table
})()

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function readZip(bytes: Uint8Array, limits: ZipLimits): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const eocd = findEndOfCentralDirectory(view)
  const count = view.getUint16(eocd + 10, true)
  const directorySize = view.getUint32(eocd + 12, true)
  const directoryOffset = view.getUint32(eocd + 16, true)
  if (count === 0xffff || directoryOffset === 0xffffffff || directorySize === 0xffffffff) fail('corrupt', 'ZIP64 archives are not supported.')
  if (count > limits.maxEntries) fail('zip_bomb', `The archive holds more than ${limits.maxEntries} entries.`)
  if (directoryOffset + directorySize > bytes.length) fail('corrupt', 'The ZIP index points past the end of the file.')

  const files = new Map<string, Uint8Array>()
  let uncompressedTotal = 0
  let cursor = directoryOffset
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(cursor, true) !== SIG_CENTRAL) fail('corrupt', 'The ZIP index is damaged.')
    const flags = view.getUint16(cursor + 8, true)
    const method = view.getUint16(cursor + 10, true)
    const expectedCrc = view.getUint32(cursor + 16, true)
    const compressedSize = view.getUint32(cursor + 20, true)
    const uncompressedSize = view.getUint32(cursor + 24, true)
    const nameLength = view.getUint16(cursor + 28, true)
    const extraLength = view.getUint16(cursor + 30, true)
    const commentLength = view.getUint16(cursor + 32, true)
    const localOffset = view.getUint32(cursor + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength))
    cursor += 46 + nameLength + extraLength + commentLength

    if (flags & 1) fail('corrupt', 'Encrypted ZIP entries are not supported.')
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) fail('corrupt', 'ZIP64 entries are not supported.')
    if (method !== 0 && method !== 8) fail('corrupt', `Unsupported ZIP compression method ${method}.`)
    if (files.has(name)) fail('bad_entry', `The archive repeats the entry ${name}.`)

    uncompressedTotal += uncompressedSize
    if (uncompressedTotal > limits.maxUncompressed) fail('zip_bomb', `The archive expands beyond ${Math.round(limits.maxUncompressed / 1024 / 1024)} MB.`)
    if (uncompressedSize > compressedSize * limits.maxRatio + 1024) fail('zip_bomb', `The entry ${name} expands more than ${limits.maxRatio}×.`)

    if (view.getUint32(localOffset, true) !== SIG_LOCAL) fail('corrupt', `The entry ${name} has no local header.`)
    const start = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true)
    if (start + compressedSize > bytes.length) fail('corrupt', `The entry ${name} is truncated.`)
    const raw = bytes.subarray(start, start + compressedSize)

    let data: Uint8Array
    if (method === 0) data = raw
    else {
      try { data = new Uint8Array(inflateRawSync(raw)) } catch { fail('corrupt', `The entry ${name} is not valid deflate data.`) }
    }
    if (data.length !== uncompressedSize) fail('corrupt', `The entry ${name} has the wrong size.`)
    if (crc32(data) !== expectedCrc) fail('corrupt', `The entry ${name} failed its CRC check.`)
    files.set(name, data)
  }
  return files
}

function findEndOfCentralDirectory(view: DataView): number {
  const lowest = Math.max(0, view.byteLength - 0xffff - 22)
  for (let offset = view.byteLength - 22; offset >= lowest; offset -= 1) {
    if (view.getUint32(offset, true) === SIG_EOCD) return offset
  }
  return fail('corrupt', 'The file is not a ZIP archive.')
}
