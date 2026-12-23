// Gera os ícones PNG (192 e 512) sem dependências: quadrado arredondado verde com uma cruz branca.
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, out) {
  const s = size / 512, r = 112 * s
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4
      const cx = Math.min(x, size - 1 - x), cy = Math.min(y, size - 1 - y)
      const inCorner = cx < r && cy < r && (r - cx) ** 2 + (r - cy) ** 2 > r * r
      const X = x / s, Y = y / s
      const cross = (X >= 216 && X < 296 && Y >= 112 && Y < 400) || (Y >= 216 && Y < 296 && X >= 112 && X < 400)
      const [R, G, B, A] = inCorner ? [0, 0, 0, 0] : cross ? [255, 255, 255, 255] : [15, 118, 110, 255]
      raw[i] = R; raw[i + 1] = G; raw[i + 2] = B; raw[i + 3] = A
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  const file = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
  writeFileSync(out, file)
}
png(192, new URL('../public/icon-192.png', import.meta.url))
png(512, new URL('../public/icon-512.png', import.meta.url))
console.log('ícones gerados')
