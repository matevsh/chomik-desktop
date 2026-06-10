import { useEffect, useState } from 'react'
import { loadSprites, type LoadedSprites } from './spritesheet'

export function useSprites(): LoadedSprites | null {
  const [sprites, setSprites] = useState<LoadedSprites | null>(null)

  useEffect(() => {
    let cancelled = false

    void loadSprites()
      .then((loaded) => {
        if (!cancelled) setSprites(loaded)
      })
      .catch((error) => {
        console.error('Could not load original hamster spritesheets, falling back to procedural placeholder.', error)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return sprites
}
