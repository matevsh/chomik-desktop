import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const sourceDir = process.argv[2]
const outDir = process.argv[3] ?? join(process.cwd(), 'public', 'assets', 'hamster')
const sheetsDir = join(outDir, 'sheets')

if (!sourceDir) {
  throw new Error('Usage: pnpm assets:build -- <source-directory> [output-directory]')
}

const animationSources = {
  idle: { file: 'pacidle0.anim', sourceFps: 12, loop: true },
  random: { file: 'pacidle1.anim', sourceFps: 18, loop: false },
  carriedStart: { file: 'paccharacter.anim', sourceFps: 24, loop: false, frameRange: [1120, 1124] },
  carried: { file: 'paccharacter.anim', sourceFps: 24, loop: true, frameRange: [1145, 1174] },
  carriedEnd: { file: 'paccharacter.anim', sourceFps: 24, loop: false, frameRange: [1175, 1189] },
  dragHover: { file: 'pacdragfile.anim', sourceFps: 24, loop: true },
  eating: { file: 'pacdropfile.anim', sourceFps: 24, loop: false },
  typing: { file: 'pactyping.anim', sourceFps: 24, loop: true },
  music: { file: 'pacmusic.anim', sourceFps: 24, loop: true },
  screenshot: { file: 'pacscreenshot.anim', sourceFps: 24, loop: false },
  sleeping: { file: 'pacidle9.anim', sourceFps: 18, loop: true },
}

await mkdir(sheetsDir, { recursive: true })

const manifest = {
  version: 2,
  skin: 'classic-brown',
  runtime: 'spritesheet',
  generatedAt: new Date().toISOString(),
  animations: {},
}

for (const [name, animation] of Object.entries(animationSources)) {
  const { file, sourceFps, loop, frameRange } = animation
  const source = join(sourceDir, file)
  const buffer = await readFile(source)
  const resources = extractQresResources(buffer)
  const framePairs = buildFramePairs(resources, file, frameRange)

  if (framePairs.length === 0) {
    throw new Error(`${file} does not contain any complete .p/.a frame pairs`)
  }

  const firstMeta = await sharp(framePairs[0].color).metadata()
  const frameWidth = firstMeta.width
  const frameHeight = firstMeta.height

  if (!frameWidth || !frameHeight) {
    throw new Error(`Could not read frame dimensions for ${file}`)
  }

  const columns = Math.min(16, framePairs.length)
  const rows = Math.ceil(framePairs.length / columns)
  const composites = []
  const warnings = []

  for (let index = 0; index < framePairs.length; index += 1) {
    const frame = framePairs[index]
    const rgbaPng = await composeRgbaFrame(frame.color, frame.alpha, frameWidth, frameHeight)
    const stats = await inspectFrame(rgbaPng, frameWidth, frameHeight)

    if (stats.whiteVisibleRatio > 0.5) {
      warnings.push(`${frame.name}: ${Math.round(stats.whiteVisibleRatio * 100)}% visible pixels are near-white`)
    }

    composites.push({
      input: rgbaPng,
      left: (index % columns) * frameWidth,
      top: Math.floor(index / columns) * frameHeight,
    })
  }

  const sheetName = `${name}.png`
  await sharp({
    create: {
      width: columns * frameWidth,
      height: rows * frameHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(join(sheetsDir, sheetName))

  manifest.animations[name] = {
    spritesheet: `sheets/${sheetName}`,
    frameWidth,
    frameHeight,
    frames: framePairs.length,
    columns,
    sourceFps,
    loop,
    source: file,
    ...(frameRange ? { frameRange } : {}),
  }

  console.log(`${name}: ${framePairs.length} frames from ${file}`)
  if (warnings.length > 0) {
    console.warn(`${name}: ${warnings.length} suspicious frames`)
    for (const warning of warnings.slice(0, 10)) console.warn(`  ${warning}`)
    if (warnings.length > 10) console.warn(`  ... ${warnings.length - 10} more`)
  }
}

await writeFile(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)

function extractQresResources(buffer) {
  if (buffer.subarray(0, 4).toString('ascii') !== 'qres') {
    throw new Error('Unsupported animation file: missing qres magic')
  }

  const treeOffset = buffer.readUInt32BE(8)
  const dataOffset = buffer.readUInt32BE(12)
  const namesOffset = buffer.readUInt32BE(16)
  const root = readTreeNode(buffer, treeOffset, namesOffset, 0)
  const resources = []

  walkTree(buffer, treeOffset, dataOffset, namesOffset, root, '', resources)
  return resources
}

function walkTree(buffer, treeOffset, dataOffset, namesOffset, node, parentPath, resources) {
  const resourcePath = parentPath ? `${parentPath}/${node.name}` : node.name

  if (node.isDirectory) {
    for (let index = 0; index < node.childCount; index += 1) {
      const child = readTreeNode(buffer, treeOffset, namesOffset, node.childOffset + index)
      walkTree(buffer, treeOffset, dataOffset, namesOffset, child, resourcePath, resources)
    }

    return
  }

  const payload = readQresPayload(buffer, dataOffset + node.dataOffset)
  resources.push({ path: resourcePath, name: node.name, payload })
}

function readTreeNode(buffer, treeOffset, namesOffset, index) {
  const offset = treeOffset + index * 14
  const nameOffset = buffer.readUInt32BE(offset)
  const flags = buffer.readUInt16BE(offset + 4)

  return {
    name: readQresName(buffer, namesOffset + nameOffset),
    isDirectory: (flags & 0x02) !== 0,
    childCount: buffer.readUInt32BE(offset + 6),
    childOffset: buffer.readUInt32BE(offset + 10),
    dataOffset: buffer.readUInt32BE(offset + 10),
  }
}

function readQresName(buffer, offset) {
  const length = buffer.readUInt16BE(offset)
  const chars = []

  for (let index = 0; index < length; index += 1) {
    chars.push(buffer.readUInt16BE(offset + 6 + index * 2))
  }

  return String.fromCharCode(...chars)
}

function readQresPayload(buffer, offset) {
  const size = buffer.readUInt32BE(offset)
  return buffer.subarray(offset + 4, offset + 4 + size)
}

function buildFramePairs(resources, file, frameRange) {
  const frames = new Map()

  for (const resource of resources) {
    const match = resource.name.match(/^(.*)\.([pa])\.jpg$/)
    if (!match) continue

    const [, baseName, kind] = match
    const frame = frames.get(baseName) ?? { color: [], alpha: [] }

    if (kind === 'p') frame.color.push(resource.payload)
    else frame.alpha.push(resource.payload)

    frames.set(baseName, frame)
  }

  const pairs = []
  const missingPairs = []

  for (const [baseName, frame] of [...frames.entries()].sort(compareFrameNames)) {
    const number = frameNumber(baseName)
    if (frameRange && (number < frameRange[0] || number > frameRange[1])) continue

    if (frame.color.length !== frame.alpha.length) {
      missingPairs.push(`${baseName}: ${frame.color.length} color, ${frame.alpha.length} alpha`)
      continue
    }

    for (let index = 0; index < frame.color.length; index += 1) {
      pairs.push({
        name: frame.color.length > 1 ? `${baseName}#${index + 1}` : baseName,
        color: frame.color[index],
        alpha: frame.alpha[index],
      })
    }
  }

  if (missingPairs.length > 0) {
    throw new Error(`${file} has incomplete frame pairs:\n${missingPairs.join('\n')}`)
  }

  return pairs
}

function compareFrameNames([left], [right]) {
  const leftNumber = frameNumber(left)
  const rightNumber = frameNumber(right)

  if (leftNumber !== rightNumber) return leftNumber - rightNumber
  return left.localeCompare(right)
}

function frameNumber(name) {
  const match = name.match(/_(\d+)$/)
  if (!match) return Number.MAX_SAFE_INTEGER
  return Number(match[1])
}

async function inspectFrame(png, width, height) {
  const raw = await sharp(png).raw().toBuffer()
  let visible = 0
  let whiteVisible = 0

  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const offset = pixel * 4
    const alpha = raw[offset + 3]
    if (alpha <= 24) continue

    visible += 1

    if (raw[offset] > 180 && raw[offset + 1] > 180 && raw[offset + 2] > 180) {
      whiteVisible += 1
    }
  }

  return {
    whiteVisibleRatio: visible > 0 ? whiteVisible / visible : 0,
  }
}

async function composeRgbaFrame(colorJpg, alphaJpg, width, height) {
  const color = await sharp(colorJpg).removeAlpha().raw().toBuffer()
  const alpha = await sharp(alphaJpg).resize(width, height).greyscale().raw().toBuffer()
  const rgba = Buffer.alloc(width * height * 4)

  for (let pixel = 0; pixel < width * height; pixel += 1) {
    rgba[pixel * 4] = color[pixel * 3]
    rgba[pixel * 4 + 1] = color[pixel * 3 + 1]
    rgba[pixel * 4 + 2] = color[pixel * 3 + 2]
    rgba[pixel * 4 + 3] = alpha[pixel]
  }

  return sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer()
}
