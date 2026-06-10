import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const output = process.argv[2] ?? join(process.cwd(), 'src-tauri', 'icons', 'icon.ico')
const size = 32
const xorBytes = size * size * 4
const andStride = Math.ceil(size / 32) * 4
const andBytes = andStride * size
const dibBytes = 40 + xorBytes + andBytes
const buffer = Buffer.alloc(6 + 16 + dibBytes)
let offset = 0

buffer.writeUInt16LE(0, offset); offset += 2
buffer.writeUInt16LE(1, offset); offset += 2
buffer.writeUInt16LE(1, offset); offset += 2
buffer.writeUInt8(size, offset); offset += 1
buffer.writeUInt8(size, offset); offset += 1
buffer.writeUInt8(0, offset); offset += 1
buffer.writeUInt8(0, offset); offset += 1
buffer.writeUInt16LE(1, offset); offset += 2
buffer.writeUInt16LE(32, offset); offset += 2
buffer.writeUInt32LE(dibBytes, offset); offset += 4
buffer.writeUInt32LE(22, offset); offset += 4

buffer.writeUInt32LE(40, offset); offset += 4
buffer.writeInt32LE(size, offset); offset += 4
buffer.writeInt32LE(size * 2, offset); offset += 4
buffer.writeUInt16LE(1, offset); offset += 2
buffer.writeUInt16LE(32, offset); offset += 2
buffer.writeUInt32LE(0, offset); offset += 4
buffer.writeUInt32LE(xorBytes, offset); offset += 4
buffer.writeInt32LE(0, offset); offset += 4
buffer.writeInt32LE(0, offset); offset += 4
buffer.writeUInt32LE(0, offset); offset += 4
buffer.writeUInt32LE(0, offset); offset += 4

for (let y = size - 1; y >= 0; y -= 1) {
  for (let x = 0; x < size; x += 1) {
    const dx = x - size / 2
    const dy = y - size / 2
    const inside = (dx * dx) / 110 + (dy * dy) / 95 <= 1
    const alpha = inside ? 255 : 0
    const shade = inside ? Math.max(0, Math.min(1, 1 - (dy + 12) / 32)) : 0
    const r = Math.round(112 + shade * 84)
    const g = Math.round(62 + shade * 48)
    const b = Math.round(30 + shade * 24)

    buffer.writeUInt8(b, offset); offset += 1
    buffer.writeUInt8(g, offset); offset += 1
    buffer.writeUInt8(r, offset); offset += 1
    buffer.writeUInt8(alpha, offset); offset += 1
  }
}

await mkdir(dirname(output), { recursive: true })
await writeFile(output, buffer)
console.log(`Wrote ${output}`)
