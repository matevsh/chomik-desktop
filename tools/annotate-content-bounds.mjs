import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

// Pixels with alpha at or below this are treated as empty when measuring
// how much of each 256x256 frame the hamster actually occupies.
const ALPHA_THRESHOLD = 8

const assetsDir = process.argv[2] ?? join(process.cwd(), 'public', 'assets', 'hamster')
const manifestPath = join(assetsDir, 'manifest.json')

const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
const unionRect = createEmptyRect()

for (const [name, animation] of Object.entries(manifest.animations)) {
  const sheetPath = join(assetsDir, animation.spritesheet)
  const { data, info } = await sharp(sheetPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const rect = measureAnimationContentRect(data, info.width, animation)

  if (rect.width === 0 || rect.height === 0) {
    throw new Error(`${name}: no visible pixels found in ${animation.spritesheet}`)
  }

  animation.contentRect = rect
  mergeRect(unionRect, rect)
  console.log(`${name}: content ${rect.width}x${rect.height} at (${rect.x}, ${rect.y})`)
}

manifest.contentRect = finishRect(unionRect)
manifest.generatedAt = new Date().toISOString()
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

console.log(
  `union: content ${manifest.contentRect.width}x${manifest.contentRect.height} at (${manifest.contentRect.x}, ${manifest.contentRect.y})`,
)

function measureAnimationContentRect(rgba, sheetWidth, animation) {
  const rect = createEmptyRect()

  for (let frame = 0; frame < animation.frames; frame += 1) {
    const frameLeft = (frame % animation.columns) * animation.frameWidth
    const frameTop = Math.floor(frame / animation.columns) * animation.frameHeight

    for (let y = 0; y < animation.frameHeight; y += 1) {
      const rowOffset = ((frameTop + y) * sheetWidth + frameLeft) * 4

      for (let x = 0; x < animation.frameWidth; x += 1) {
        if (rgba[rowOffset + x * 4 + 3] <= ALPHA_THRESHOLD) continue

        if (x < rect.left) rect.left = x
        if (x > rect.right) rect.right = x
        if (y < rect.top) rect.top = y
        if (y > rect.bottom) rect.bottom = y
      }
    }
  }

  return finishRect(rect)
}

function createEmptyRect() {
  return { left: Number.POSITIVE_INFINITY, top: Number.POSITIVE_INFINITY, right: -1, bottom: -1 }
}

function mergeRect(target, rect) {
  target.left = Math.min(target.left, rect.x)
  target.top = Math.min(target.top, rect.y)
  target.right = Math.max(target.right, rect.x + rect.width - 1)
  target.bottom = Math.max(target.bottom, rect.y + rect.height - 1)
}

function finishRect(rect) {
  if (rect.right < rect.left || rect.bottom < rect.top) {
    return { x: 0, y: 0, width: 0, height: 0 }
  }

  return {
    x: rect.left,
    y: rect.top,
    width: rect.right - rect.left + 1,
    height: rect.bottom - rect.top + 1,
  }
}
