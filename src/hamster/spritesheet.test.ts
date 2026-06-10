import { describe, expect, it } from 'vitest'
import { getHamsterHitRect, isPointOverHamster, type LoadedSprites } from './spritesheet'

const sprites: LoadedSprites = {
  manifest: {
    version: 2,
    skin: 'test',
    runtime: 'spritesheet',
    contentRect: { x: 10, y: 20, width: 100, height: 200 },
    animations: {
      idle: {
        spritesheet: 'idle.png',
        frameWidth: 256,
        frameHeight: 256,
        frames: 4,
        columns: 2,
        sourceFps: 12,
        loop: true,
        source: 'test',
        contentRect: { x: 30, y: 60, width: 40, height: 80 },
      },
    },
  },
  images: {},
}

describe('spritesheet hit testing', () => {
  it('maps animation content bounds into a centered viewport', () => {
    expect(getHamsterHitRect(sprites, 'idle', 200, 200)).toEqual({
      x: 70,
      y: 40,
      width: 40,
      height: 80,
    })
  })

  it('supports padding around the visible hamster content', () => {
    expect(isPointOverHamster(sprites, 'idle', { x: 65, y: 35 }, 200, 200, 5)).toBe(true)
    expect(isPointOverHamster(sprites, 'idle', { x: 64, y: 34 }, 200, 200, 5)).toBe(false)
  })

  it('falls back to the idle animation for missing states', () => {
    expect(getHamsterHitRect(sprites, 'music', 200, 200)).toEqual({
      x: 70,
      y: 40,
      width: 40,
      height: 80,
    })
  })
})
