import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import sharp from 'sharp'

const DEFAULTS = {
  shadowMaxAlpha: 220,
  shadowMaxLuminance: 130,
  shadowMaxChroma: 20,
  shadowStartRatio: 200 / 256,
  transparentAlpha: 16,
  opaqueAlpha: 240,
}

const options = parseArguments(process.argv.slice(2))
const assetsDir = options.assetsDir ?? join(process.cwd(), 'public', 'assets', 'hamster')
const manifestPath = join(assetsDir, 'manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
const runId = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')

if (options.preview) {
  const previewDir = options.previewDir ?? join(tmpdir(), `chomik-desktop-cleanup-preview-${runId}`)
  await createPreview(manifest, assetsDir, previewDir, options)
  console.log(`Preview written to ${previewDir}`)
} else if (options.write) {
  await cleanSheets(manifest, assetsDir, runId, options)
} else {
  printUsage()
}

async function createPreview(spriteManifest, rootDir, previewDir, cleanupOptions) {
  const beforeDir = join(previewDir, 'before')
  const afterDir = join(previewDir, 'after')
  const comparisonsDir = join(previewDir, 'comparisons')
  const darkComparisonsDir = join(previewDir, 'comparisons-dark')
  await Promise.all([
    mkdir(beforeDir, { recursive: true }),
    mkdir(afterDir, { recursive: true }),
    mkdir(comparisonsDir, { recursive: true }),
    mkdir(darkComparisonsDir, { recursive: true }),
  ])

  const comparisonBuffers = []
  const darkComparisonBuffers = []
  const report = {
    generatedAt: new Date().toISOString(),
    options: serializableOptions(cleanupOptions),
    frames: [],
    totals: createEmptyStats(),
  }

  for (const [name, animation] of Object.entries(spriteManifest.animations)) {
    const sheetPath = join(rootDir, animation.spritesheet)
    const { data, info } = await sharp(sheetPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const frameIndexes = selectPreviewFrames(animation.frames)

    for (const frameIndex of frameIndexes) {
      const before = extractFrame(data, info.width, animation, frameIndex)
      const { data: after, stats } = cleanupFrame(
        Buffer.from(before),
        animation.frameWidth,
        animation.frameHeight,
        cleanupOptions,
      )
      const fileName = `${name}-${String(frameIndex).padStart(4, '0')}.png`
      const beforePng = await rawFrameToPng(before, animation.frameWidth, animation.frameHeight)
      const afterPng = await rawFrameToPng(after, animation.frameWidth, animation.frameHeight)
      const comparison = await createComparison(beforePng, afterPng, `${name} / frame ${frameIndex}`, 'checkerboard')
      const darkComparison = await createComparison(beforePng, afterPng, `${name} / frame ${frameIndex}`, 'dark')

      await Promise.all([
        writeFile(join(beforeDir, fileName), beforePng),
        writeFile(join(afterDir, fileName), afterPng),
        writeFile(join(comparisonsDir, fileName), comparison),
        writeFile(join(darkComparisonsDir, fileName), darkComparison),
      ])

      comparisonBuffers.push(comparison)
      darkComparisonBuffers.push(darkComparison)
      report.frames.push({ animation: name, frame: frameIndex, ...stats })
      addStats(report.totals, stats)
    }
  }

  const contactSheet = await createContactSheet(comparisonBuffers)
  const darkContactSheet = await createContactSheet(darkComparisonBuffers)
  await Promise.all([
    writeFile(join(previewDir, 'contact-sheet.png'), contactSheet),
    writeFile(join(previewDir, 'contact-sheet-dark.png'), darkContactSheet),
    writeFile(join(previewDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`),
  ])
}

async function cleanSheets(spriteManifest, rootDir, runIdentifier, cleanupOptions) {
  if (spriteManifest.assetCleanup && !cleanupOptions.force) {
    throw new Error(
      `Assets were already cleaned at ${spriteManifest.assetCleanup.generatedAt}. Restore the backup or pass --force.`,
    )
  }

  const sheetsDir = join(rootDir, 'sheets')
  const stagingDir = join(tmpdir(), `chomik-desktop-cleanup-staging-${runIdentifier}`)
  const backupDir = join(tmpdir(), `chomik-desktop-sheets-backup-${runIdentifier}`)
  await Promise.all([mkdir(stagingDir, { recursive: true }), mkdir(backupDir, { recursive: true })])

  const totals = createEmptyStats()

  try {
    for (const [name, animation] of Object.entries(spriteManifest.animations)) {
      const sheetPath = join(rootDir, animation.spritesheet)
      const { data, info } = await sharp(sheetPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true })

      if (info.width % animation.frameWidth !== 0 || info.height % animation.frameHeight !== 0) {
        throw new Error(`${name}: sheet dimensions are not divisible by the frame dimensions`)
      }

      for (let frameIndex = 0; frameIndex < animation.frames; frameIndex += 1) {
        const frame = extractFrame(data, info.width, animation, frameIndex)
        const result = cleanupFrame(frame, animation.frameWidth, animation.frameHeight, cleanupOptions)
        writeFrame(data, info.width, animation, frameIndex, result.data)
        addStats(totals, result.stats)
      }

      const stagedPath = join(stagingDir, basename(sheetPath))
      await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile(stagedPath)
      console.log(`${name}: cleaned ${animation.frames} frames`)
    }

    const sheetNames = [...new Set(Object.values(spriteManifest.animations).map((animation) => basename(animation.spritesheet)))]

    for (const sheetName of sheetNames) {
      await copyFile(join(sheetsDir, sheetName), join(backupDir, sheetName))
    }
    await copyFile(join(rootDir, 'manifest.json'), join(backupDir, 'manifest.json'))

    for (const sheetName of sheetNames) {
      await copyFile(join(stagingDir, sheetName), join(sheetsDir, sheetName))
    }

    spriteManifest.assetCleanup = {
      version: 1,
      generatedAt: new Date().toISOString(),
      options: serializableOptions(cleanupOptions),
    }
    await writeFile(join(rootDir, 'manifest.json'), `${JSON.stringify(spriteManifest, null, 2)}\n`)
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }

  console.log(`Backup written to ${backupDir}`)
  console.log(`Removed shadow pixels: ${totals.shadowRemoved}`)
  console.log(`Alpha hardened to transparent: ${totals.alphaToTransparent}`)
  console.log(`Alpha hardened to opaque: ${totals.alphaToOpaque}`)
  console.log(`Edge colors decontaminated: ${totals.edgesDecontaminated}`)
}

function cleanupFrame(rgba, width, height, cleanupOptions) {
  const stats = createEmptyStats()
  const shadowStartY = Math.floor(height * cleanupOptions.shadowStartRatio)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const red = rgba[offset]
      const green = rgba[offset + 1]
      const blue = rgba[offset + 2]
      const alpha = rgba[offset + 3]

      if (
        y >= shadowStartY &&
        alpha > 0 &&
        alpha < cleanupOptions.shadowMaxAlpha &&
        luminance(red, green, blue) <= cleanupOptions.shadowMaxLuminance &&
        chroma(red, green, blue) <= cleanupOptions.shadowMaxChroma
      ) {
        rgba[offset + 3] = 0
        stats.shadowRemoved += 1
        continue
      }

      if (alpha > 0 && alpha < cleanupOptions.transparentAlpha) {
        rgba[offset + 3] = 0
        stats.alphaToTransparent += 1
      } else if (alpha > cleanupOptions.opaqueAlpha && alpha < 255) {
        rgba[offset + 3] = 255
        stats.alphaToOpaque += 1
      }
    }
  }

  stats.edgesDecontaminated = decontaminateEdges(rgba, width, height)
  return { data: rgba, stats }
}

function decontaminateEdges(rgba, width, height) {
  const pixelCount = width * height
  const nearestOpaque = new Int32Array(pixelCount)
  nearestOpaque.fill(-1)
  const queue = new Int32Array(pixelCount)
  let queueStart = 0
  let queueEnd = 0

  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if (rgba[pixel * 4 + 3] !== 255) continue
    nearestOpaque[pixel] = pixel
    queue[queueEnd] = pixel
    queueEnd += 1
  }

  while (queueStart < queueEnd) {
    const pixel = queue[queueStart]
    queueStart += 1
    const x = pixel % width
    const y = Math.floor(pixel / width)
    const source = nearestOpaque[pixel]

    for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
      const neighborY = y + offsetY
      if (neighborY < 0 || neighborY >= height) continue

      for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
        if (offsetX === 0 && offsetY === 0) continue
        const neighborX = x + offsetX
        if (neighborX < 0 || neighborX >= width) continue

        const neighbor = neighborY * width + neighborX
        if (nearestOpaque[neighbor] !== -1) continue
        nearestOpaque[neighbor] = source
        queue[queueEnd] = neighbor
        queueEnd += 1
      }
    }
  }

  let changed = 0

  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    const targetOffset = pixel * 4
    const alpha = rgba[targetOffset + 3]
    const sourcePixel = nearestOpaque[pixel]
    if (alpha === 0 || alpha === 255 || sourcePixel < 0) continue

    const sourceOffset = sourcePixel * 4
    const red = rgba[sourceOffset]
    const green = rgba[sourceOffset + 1]
    const blue = rgba[sourceOffset + 2]
    if (rgba[targetOffset] === red && rgba[targetOffset + 1] === green && rgba[targetOffset + 2] === blue) continue

    rgba[targetOffset] = red
    rgba[targetOffset + 1] = green
    rgba[targetOffset + 2] = blue
    changed += 1
  }

  return changed
}

function extractFrame(sheet, sheetWidth, animation, frameIndex) {
  const frame = Buffer.alloc(animation.frameWidth * animation.frameHeight * 4)
  const frameLeft = (frameIndex % animation.columns) * animation.frameWidth
  const frameTop = Math.floor(frameIndex / animation.columns) * animation.frameHeight

  for (let y = 0; y < animation.frameHeight; y += 1) {
    const sourceStart = ((frameTop + y) * sheetWidth + frameLeft) * 4
    const targetStart = y * animation.frameWidth * 4
    sheet.copy(frame, targetStart, sourceStart, sourceStart + animation.frameWidth * 4)
  }

  return frame
}

function writeFrame(sheet, sheetWidth, animation, frameIndex, frame) {
  const frameLeft = (frameIndex % animation.columns) * animation.frameWidth
  const frameTop = Math.floor(frameIndex / animation.columns) * animation.frameHeight

  for (let y = 0; y < animation.frameHeight; y += 1) {
    const sourceStart = y * animation.frameWidth * 4
    const targetStart = ((frameTop + y) * sheetWidth + frameLeft) * 4
    frame.copy(sheet, targetStart, sourceStart, sourceStart + animation.frameWidth * 4)
  }
}

async function rawFrameToPng(frame, width, height) {
  return sharp(frame, { raw: { width, height, channels: 4 } }).png().toBuffer()
}

async function createComparison(beforePng, afterPng, label, backgroundStyle) {
  const frameSize = 256
  const headerHeight = 36
  const gap = 8
  const width = frameSize * 2 + gap
  const height = frameSize + headerHeight
  const background =
    backgroundStyle === 'dark'
      ? solidBackgroundSvg(width, height, headerHeight, '#262626')
      : checkerboardSvg(width, height, headerHeight)
  const labels = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <style>
        text { font-family: Segoe UI, Arial, sans-serif; fill: #f5f5f5; font-size: 13px; }
        .title { font-weight: 600; }
        .side { fill: #bdbdbd; font-size: 11px; }
      </style>
      <text class="title" x="8" y="15">${escapeXml(label)}</text>
      <text class="side" x="8" y="31">before</text>
      <text class="side" x="${frameSize + gap + 8}" y="31">after</text>
    </svg>
  `)

  return sharp(background)
    .composite([
      { input: beforePng, left: 0, top: headerHeight },
      { input: afterPng, left: frameSize + gap, top: headerHeight },
      { input: labels, left: 0, top: 0 },
    ])
    .png()
    .toBuffer()
}

async function createContactSheet(comparisons) {
  const columns = 3
  const cellWidth = 520
  const cellHeight = 292
  const rows = Math.ceil(comparisons.length / columns)
  const composites = comparisons.map((input, index) => ({
    input,
    left: (index % columns) * cellWidth,
    top: Math.floor(index / columns) * cellHeight,
  }))

  return sharp({
    create: {
      width: columns * cellWidth,
      height: rows * cellHeight,
      channels: 4,
      background: '#151515',
    },
  })
    .composite(composites)
    .png()
    .toBuffer()
}

function checkerboardSvg(width, height, headerHeight) {
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="checker" width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill="#d7d7d7"/>
          <rect width="8" height="8" fill="#f2f2f2"/>
          <rect x="8" y="8" width="8" height="8" fill="#f2f2f2"/>
        </pattern>
      </defs>
      <rect width="${width}" height="${headerHeight}" fill="#202020"/>
      <rect y="${headerHeight}" width="${width}" height="${height - headerHeight}" fill="url(#checker)"/>
    </svg>
  `)
}

function solidBackgroundSvg(width, height, headerHeight, color) {
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${width}" height="${headerHeight}" fill="#202020"/>
      <rect y="${headerHeight}" width="${width}" height="${height - headerHeight}" fill="${color}"/>
    </svg>
  `)
}

function selectPreviewFrames(frameCount) {
  if (frameCount <= 3) return Array.from({ length: frameCount }, (_, index) => index)
  return [...new Set([0, Math.floor((frameCount - 1) / 2), frameCount - 1])]
}

function parseArguments(args) {
  const parsed = { ...DEFAULTS, preview: false, write: false, force: false }

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]

    if (argument === '--preview') parsed.preview = true
    else if (argument === '--write') parsed.write = true
    else if (argument === '--force') parsed.force = true
    else if (argument === '--assets-dir') parsed.assetsDir = requireValue(args, ++index, argument)
    else if (argument === '--preview-dir') parsed.previewDir = requireValue(args, ++index, argument)
    else if (argument === '--shadow-max-alpha') parsed.shadowMaxAlpha = parseNumber(args, ++index, argument)
    else if (argument === '--shadow-max-luminance') parsed.shadowMaxLuminance = parseNumber(args, ++index, argument)
    else if (argument === '--shadow-max-chroma') parsed.shadowMaxChroma = parseNumber(args, ++index, argument)
    else if (argument === '--shadow-start-ratio') parsed.shadowStartRatio = parseNumber(args, ++index, argument)
    else if (argument === '--transparent-alpha') parsed.transparentAlpha = parseNumber(args, ++index, argument)
    else if (argument === '--opaque-alpha') parsed.opaqueAlpha = parseNumber(args, ++index, argument)
    else throw new Error(`Unknown argument: ${argument}`)
  }

  if (parsed.preview && parsed.write) throw new Error('Choose either --preview or --write')
  validateOptions(parsed)
  return parsed
}

function requireValue(args, index, argument) {
  const value = args[index]
  if (!value) throw new Error(`${argument} requires a value`)
  return value
}

function parseNumber(args, index, argument) {
  const value = Number(requireValue(args, index, argument))
  if (!Number.isFinite(value)) throw new Error(`${argument} requires a number`)
  return value
}

function validateOptions(parsed) {
  validateRange(parsed.shadowMaxAlpha, 1, 255, '--shadow-max-alpha')
  validateRange(parsed.shadowMaxLuminance, 0, 255, '--shadow-max-luminance')
  validateRange(parsed.shadowMaxChroma, 0, 255, '--shadow-max-chroma')
  validateRange(parsed.shadowStartRatio, 0, 1, '--shadow-start-ratio')
  validateRange(parsed.transparentAlpha, 0, 255, '--transparent-alpha')
  validateRange(parsed.opaqueAlpha, 0, 255, '--opaque-alpha')

  if (parsed.transparentAlpha >= parsed.opaqueAlpha) {
    throw new Error('--transparent-alpha must be lower than --opaque-alpha')
  }
}

function validateRange(value, minimum, maximum, argument) {
  if (value < minimum || value > maximum) {
    throw new Error(`${argument} must be between ${minimum} and ${maximum}`)
  }
}

function luminance(red, green, blue) {
  return red * 0.2126 + green * 0.7152 + blue * 0.0722
}

function chroma(red, green, blue) {
  return Math.max(red, green, blue) - Math.min(red, green, blue)
}

function createEmptyStats() {
  return {
    shadowRemoved: 0,
    alphaToTransparent: 0,
    alphaToOpaque: 0,
    edgesDecontaminated: 0,
  }
}

function addStats(target, source) {
  for (const key of Object.keys(target)) target[key] += source[key]
}

function serializableOptions(cleanupOptions) {
  return {
    shadowMaxAlpha: cleanupOptions.shadowMaxAlpha,
    shadowMaxLuminance: cleanupOptions.shadowMaxLuminance,
    shadowMaxChroma: cleanupOptions.shadowMaxChroma,
    shadowStartRatio: cleanupOptions.shadowStartRatio,
    transparentAlpha: cleanupOptions.transparentAlpha,
    opaqueAlpha: cleanupOptions.opaqueAlpha,
  }
}

function escapeXml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

function printUsage() {
  console.log(`Usage:
  node tools/cleanup-sprites.mjs --preview [--preview-dir <path>]
  node tools/cleanup-sprites.mjs --write [--force]

Optional thresholds:
  --shadow-max-alpha <number>       default ${DEFAULTS.shadowMaxAlpha}
  --shadow-max-luminance <number>   default ${DEFAULTS.shadowMaxLuminance}
  --shadow-max-chroma <number>      default ${DEFAULTS.shadowMaxChroma}
  --shadow-start-ratio <number>     default ${DEFAULTS.shadowStartRatio}
  --transparent-alpha <number>      default ${DEFAULTS.transparentAlpha}
  --opaque-alpha <number>           default ${DEFAULTS.opaqueAlpha}`)
}
