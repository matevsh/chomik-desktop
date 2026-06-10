import { useEffect, useRef } from 'react'
import './App.css'
import { AnimationCanvas } from './hamster/AnimationCanvas'
import { ResizeGrip } from './hamster/ResizeGrip'
import { isPointOverHamster } from './hamster/spritesheet'
import { useSprites } from './hamster/useSprites'
import {
  getHamsterWindow,
  listenForAbout,
  listenForDroppedFiles,
  listenForSystemEvents,
  loadConfig,
  moveDroppedFiles,
  saveWindowPosition,
  type DragPoint,
} from './tauriBridge'
import { useHamsterController } from './hamster/useHamsterController'
import type { SystemEvent } from './types'

// Extra slack around the hamster's visible pixels when checking whether a
// dragged file is "on" him; drops outside this area are ignored.
const DROP_TARGET_PADDING_PX = 12

function App() {
  const hamster = useHamsterController({ moveDroppedFiles })
  const hamsterRef = useRef(hamster)
  const sprites = useSprites()
  const spritesRef = useRef(sprites)

  useEffect(() => {
    hamsterRef.current = hamster
  }, [hamster])

  useEffect(() => {
    spritesRef.current = sprites
  }, [sprites])

  useEffect(() => {
    void loadConfig()

    const randomTimer = window.setInterval(() => {
      hamsterRef.current.playRandomAnimation()
    }, 22_000 + Math.random() * 30_000)

    const syncTimer = window.setInterval(async () => {
      const windowRef = getHamsterWindow()
      const position = await windowRef.outerPosition()
      await saveWindowPosition(position.x, position.y)
    }, 2500)

    const unlisteners: Array<() => void> = []

    void listenForSystemEvents((event) => {
      handleSystemEvent(event)
    }).then((unlisten) => unlisteners.push(unlisten))

    // Drag positions are physical pixels relative to the window; the hamster
    // hit rect is the current state's measured content, not the whole window.
    function isDragPointOverHamster(position: DragPoint) {
      const loadedSprites = spritesRef.current
      if (!loadedSprites) return true

      const dpr = window.devicePixelRatio || 1
      const point = { x: position.x / dpr, y: position.y / dpr }
      return isPointOverHamster(
        loadedSprites,
        hamsterRef.current.state,
        point,
        window.innerWidth,
        window.innerHeight,
        DROP_TARGET_PADDING_PX,
      )
    }

    void listenForDroppedFiles({
      onEnter: (paths, position) => {
        if (isDragPointOverHamster(position)) hamsterRef.current.handleDragEnter(paths)
      },
      onHover: (position) => {
        if (isDragPointOverHamster(position)) hamsterRef.current.handleDragHover()
        else hamsterRef.current.handleDragLeave()
      },
      onLeave: () => hamsterRef.current.handleDragLeave(),
      onDrop: async (paths, position) => {
        if (isDragPointOverHamster(position)) await hamsterRef.current.handleDrop(paths)
        else hamsterRef.current.handleDragLeave()
      },
    }).then((unlisten) => unlisteners.push(unlisten))

    void listenForAbout(() => {
      window.alert('ChomikBox MVP\nBrązowy chomik desktopowy dla Windows.')
    }).then((unlisten) => unlisteners.push(unlisten))

    function handleSystemEvent(event: SystemEvent) {
      if (event.kind === 'fullscreen') {
        const windowRef = getHamsterWindow()
        if (event.active) void windowRef.hide()
        else void windowRef.show()
        return
      }

      hamsterRef.current.handleSystemEvent(event)
    }

    return () => {
      window.clearInterval(randomTimer)
      window.clearInterval(syncTimer)
      unlisteners.forEach((unlisten) => unlisten())
    }
  }, [])

  return (
    <main className="hamster-shell">
      <AnimationCanvas
        state={hamster.state}
        sprites={sprites}
        onWindowDragStart={hamster.handleWindowDragStart}
        onWindowDragEnd={hamster.handleWindowDragEnd}
      />
      <ResizeGrip />
    </main>
  )
}

export default App
