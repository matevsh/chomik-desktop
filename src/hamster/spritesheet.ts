import type { HamsterState } from '../types'

export interface ContentRect {
  x: number
  y: number
  width: number
  height: number
}

export interface SpriteAnimation {
  spritesheet: string
  frameWidth: number
  frameHeight: number
  frames: number
  columns: number
  sourceFps: number
  loop: boolean
  source: string
  frameRange?: [number, number]
  contentRect?: ContentRect
}

export interface SpriteManifest {
  version: number
  skin: string
  runtime: 'spritesheet'
  animations: Partial<Record<HamsterState, SpriteAnimation>>
  // Union of every animation's contentRect, measured by tools/annotate-content-bounds.mjs.
  // All sheets share one frame coordinate space, so cropping to this rect keeps
  // states aligned while trimming the dead margins of the 256x256 frames.
  contentRect?: ContentRect
}

export interface LoadedSprites {
  manifest: SpriteManifest
  images: Partial<Record<HamsterState, HTMLImageElement>>
}

export async function loadSprites(): Promise<LoadedSprites> {
  const manifestUrl = '/assets/hamster/manifest.json'
  const manifest = (await fetchJson(manifestUrl)) as SpriteManifest
  const images: Partial<Record<HamsterState, HTMLImageElement>> = {}

  await Promise.all(
    Object.entries(manifest.animations).map(async ([state, animation]) => {
      if (!animation) return

      images[state as HamsterState] = await loadImage(`/assets/hamster/${animation.spritesheet}`)
    }),
  )

  return { manifest, images }
}

export function drawSpriteFrame(
  ctx: CanvasRenderingContext2D,
  loaded: LoadedSprites,
  state: HamsterState,
  elapsedMs: number,
  width: number,
  height: number,
) {
  const animation = loaded.manifest.animations[state] ?? loaded.manifest.animations.idle
  const image = loaded.images[state] ?? loaded.images.idle

  if (!animation || !image) return false

  const frameDuration = 1000 / animation.sourceFps
  const rawFrame = Math.floor(elapsedMs / frameDuration)
  const frame = animation.loop ? rawFrame % animation.frames : Math.min(rawFrame, animation.frames - 1)
  const frameLeft = (frame % animation.columns) * animation.frameWidth
  const frameTop = Math.floor(frame / animation.columns) * animation.frameHeight

  const { crop, scale, offsetX, offsetY } = getViewportTransform(loaded.manifest, animation, width, height)

  ctx.drawImage(
    image,
    frameLeft + crop.x,
    frameTop + crop.y,
    crop.width,
    crop.height,
    offsetX,
    offsetY,
    crop.width * scale,
    crop.height * scale,
  )

  return true
}

export function getHamsterHitRect(
  loaded: LoadedSprites,
  state: HamsterState,
  viewportWidth: number,
  viewportHeight: number,
  padding = 0,
): ContentRect {
  const animation = loaded.manifest.animations[state] ?? loaded.manifest.animations.idle
  if (!animation) return { x: 0, y: 0, width: viewportWidth, height: viewportHeight }

  const { crop, scale, offsetX, offsetY } = getViewportTransform(loaded.manifest, animation, viewportWidth, viewportHeight)
  const content = animation.contentRect ?? crop

  return {
    x: offsetX + (content.x - crop.x) * scale - padding,
    y: offsetY + (content.y - crop.y) * scale - padding,
    width: content.width * scale + padding * 2,
    height: content.height * scale + padding * 2,
  }
}

export function isPointOverHamster(
  loaded: LoadedSprites,
  state: HamsterState,
  point: { x: number; y: number },
  viewportWidth: number,
  viewportHeight: number,
  padding = 0,
): boolean {
  const rect = getHamsterHitRect(loaded, state, viewportWidth, viewportHeight, padding)
  return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height
}

function getViewportTransform(
  manifest: SpriteManifest,
  animation: SpriteAnimation,
  viewportWidth: number,
  viewportHeight: number,
) {
  const crop = manifest.contentRect ?? { x: 0, y: 0, width: animation.frameWidth, height: animation.frameHeight }
  const scale = Math.min(viewportWidth / crop.width, viewportHeight / crop.height)

  return {
    crop,
    scale,
    offsetX: (viewportWidth - crop.width * scale) / 2,
    offsetY: (viewportHeight - crop.height * scale) / 2,
  }
}

async function fetchJson(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`)
  return response.json()
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Failed to load image ${src}`))
    image.src = src
  })
}
