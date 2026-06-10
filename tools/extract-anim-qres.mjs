import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'

const defaultInput = 'C:\\Users\\mateu\\AppData\\Local\\Temp\\chomikbox_extract\\Program Files\\ChomikBox\\files\\anim'
const inputDir = process.argv[2] ?? defaultInput
const outputDir = process.argv[3] ?? join(process.cwd(), 'workbench', 'extracted-anim')

await mkdir(outputDir, { recursive: true })

const files = (await readdir(inputDir)).filter((file) => file.endsWith('.anim'))

for (const file of files) {
  const source = join(inputDir, file)
  const target = join(outputDir, basename(file, extname(file)))
  await mkdir(target, { recursive: true })

  const buffer = await readFile(source)
  const xml = extractXml(buffer)
  if (xml) await writeFile(join(target, 'animation.xml'), xml)

  const images = extractJpegs(buffer)
  await Promise.all(
    images.map((image, index) => writeFile(join(target, `frame_${String(index).padStart(4, '0')}.jpg`), image)),
  )

  await writeFile(
    join(target, 'metadata.json'),
    JSON.stringify(
      {
        source,
        imageCount: images.length,
        hasXml: Boolean(xml),
        nextStep: 'Pair .p/.a frames, compose PNG alpha, interpolate to 60fps, then build spritesheets.',
      },
      null,
      2,
    ),
  )

  console.log(`${file}: extracted ${images.length} JPEG payloads`)
}

function extractXml(buffer) {
  const start = buffer.indexOf(Buffer.from('<?xml'))
  const end = buffer.indexOf(Buffer.from('</opml>'))
  if (start === -1 || end === -1) return null

  return buffer.subarray(start, end + '</opml>'.length).toString('utf8')
}

function extractJpegs(buffer) {
  const images = []

  for (let offset = 0; offset < buffer.length - 2; offset += 1) {
    const isJpegStart = buffer[offset] === 0xff && buffer[offset + 1] === 0xd8 && buffer[offset + 2] === 0xff
    if (!isJpegStart) continue

    for (let end = offset + 2; end < buffer.length - 1; end += 1) {
      const isJpegEnd = buffer[end] === 0xff && buffer[end + 1] === 0xd9
      if (!isJpegEnd) continue

      images.push(buffer.subarray(offset, end + 2))
      offset = end + 1
      break
    }
  }

  return images
}
