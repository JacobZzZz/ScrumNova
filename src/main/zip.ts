import { deflateRawSync, inflateRawSync } from 'zlib'

export interface ZipEntryInput {
  name: string
  data: Buffer
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

const ALREADY_COMPRESSED_RE = /\.(png|jpe?g|webp|gif|zip)$/i

export function createZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localChunks: Buffer[] = []
  const centralChunks: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '')
    const nameBuf = Buffer.from(cleanName, 'utf8')
    const rawData = entry.data
    const crc = computeCrc32(rawData)

    let method = 0
    let payload = rawData
    if (!ALREADY_COMPRESSED_RE.test(cleanName) && rawData.length > 64) {
      const deflated = deflateRawSync(rawData)
      if (deflated.length < rawData.length) {
        method = 8
        payload = deflated
      }
    }

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4) // version needed: 2.0
    localHeader.writeUInt16LE(0x0800, 6) // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(0, 10) // mod time
    localHeader.writeUInt16LE(0x597e, 12) // mod date
    localHeader.writeUInt32LE(crc, 14)
    localHeader.writeUInt32LE(payload.length, 18)
    localHeader.writeUInt32LE(rawData.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28)

    localChunks.push(localHeader, nameBuf, payload)

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4) // version made by
    centralHeader.writeUInt16LE(20, 6) // version needed
    centralHeader.writeUInt16LE(0x0800, 8) // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(0, 12)
    centralHeader.writeUInt16LE(0x597e, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(payload.length, 20)
    centralHeader.writeUInt32LE(rawData.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30) // extra length
    centralHeader.writeUInt16LE(0, 32) // comment length
    centralHeader.writeUInt16LE(0, 34) // disk start
    centralHeader.writeUInt16LE(0, 36) // internal attrs
    centralHeader.writeUInt32LE(0, 38) // external attrs
    centralHeader.writeUInt32LE(offset, 42) // local header offset

    centralChunks.push(centralHeader, nameBuf)
    offset += localHeader.length + nameBuf.length + payload.length
  }

  const centralDirBuf = Buffer.concat(centralChunks)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDirBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localChunks, centralDirBuf, eocd])
}

export function extractZipBuffer(zipBuf: Buffer): Map<string, Buffer> {
  if (zipBuf.length < 22) {
    throw new Error('无效的 ZIP 压缩包文件')
  }

  let eocdOffset = -1
  const minOffset = Math.max(0, zipBuf.length - 65557)
  for (let i = zipBuf.length - 22; i >= minOffset; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) {
    throw new Error('无法解析 ZIP 目录结构，请确认文件未损坏')
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10)
  const centralDirOffset = zipBuf.readUInt32LE(eocdOffset + 16)

  const files = new Map<string, Buffer>()
  let cursor = centralDirOffset

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > zipBuf.length || zipBuf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('ZIP 中央目录损坏')
    }

    const method = zipBuf.readUInt16LE(cursor + 10)
    const expectedCrc = zipBuf.readUInt32LE(cursor + 16)
    const compressedSize = zipBuf.readUInt32LE(cursor + 20)
    const nameLen = zipBuf.readUInt16LE(cursor + 28)
    const extraLen = zipBuf.readUInt16LE(cursor + 30)
    const commentLen = zipBuf.readUInt16LE(cursor + 32)
    const localOffset = zipBuf.readUInt32LE(cursor + 42)

    const rawName = zipBuf
      .subarray(cursor + 46, cursor + 46 + nameLen)
      .toString('utf8')
      .replace(/\\/g, '/')
    cursor += 46 + nameLen + extraLen + commentLen

    // 跳过目录项与非法路径
    if (!rawName || rawName.endsWith('/') || rawName.includes('..')) {
      continue
    }

    if (localOffset + 30 > zipBuf.length || zipBuf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`ZIP 条目损坏：${rawName}`)
    }
    const localNameLen = zipBuf.readUInt16LE(localOffset + 26)
    const localExtraLen = zipBuf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const compressedSlice = zipBuf.subarray(dataStart, dataStart + compressedSize)

    let data: Buffer
    if (method === 0) {
      data = Buffer.from(compressedSlice)
    } else if (method === 8) {
      data = inflateRawSync(compressedSlice)
    } else {
      throw new Error(`不支持的 ZIP 压缩算法 (${method})：${rawName}`)
    }

    if (computeCrc32(data) !== expectedCrc) {
      throw new Error(`文件校验失败（CRC32 不匹配）：${rawName}`)
    }

    files.set(rawName.replace(/^\/+/, ''), data)
  }

  return files
}
