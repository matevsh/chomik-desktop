import { useEffect, useRef, type PointerEvent } from 'react'
import { getHamsterWindow, listenForWindowDragRelease, watchWindowDragRelease } from '../tauriBridge'
import type { HamsterState } from '../types'
import { drawHamster } from './drawHamster'
import { drawSpriteFrame, type LoadedSprites } from './spritesheet'

const HIT_SAMPLE_RADIUS_CSS_PX = 3
const HIT_ALPHA_THRESHOLD = 16

interface AnimationCanvasProps {
  state: HamsterState
  sprites: LoadedSprites | null
  onWindowDragStart: () => void
  onWindowDragEnd: () => void
}

export function AnimationCanvas({ state, sprites, onWindowDragStart, onWindowDragEnd }: AnimationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const contextRef = useRef<CanvasRenderingContext2D | null>(null)
  const stateRef = useRef(state)
  const loadedSpritesRef = useRef<LoadedSprites | null>(sprites)
  const stateStartedAtRef = useRef(0)
  const isWindowDraggingRef = useRef(false)
  const currentDragIdRef = useRef(0)
  const dragCallbacksRef = useRef({ onWindowDragStart, onWindowDragEnd })

  useEffect(() => {
    dragCallbacksRef.current = { onWindowDragStart, onWindowDragEnd }
  }, [onWindowDragStart, onWindowDragEnd])

  useEffect(() => {
    loadedSpritesRef.current = sprites
  }, [sprites])

  useEffect(() => {
    if (stateStartedAtRef.current === 0) stateStartedAtRef.current = performance.now()

    if (stateRef.current !== state) {
      stateStartedAtRef.current = performance.now()
    }
    stateRef.current = state
  }, [state])

  function finishWindowDrag(dragId: number) {
    if (!isWindowDraggingRef.current) return
    if (dragId !== currentDragIdRef.current) return

    isWindowDraggingRef.current = false
    dragCallbacksRef.current.onWindowDragEnd()
  }

  useEffect(() => {
    let unlisten: (() => void) | null = null
    let cancelled = false

    void listenForWindowDragRelease((event) => {
      finishWindowDrag(event.dragId)
    }).then((nextUnlisten) => {
      if (cancelled) nextUnlisten()
      else unlisten = nextUnlisten
    })

    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    contextRef.current = context

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.floor(window.innerWidth * dpr)
      canvas.height = Math.floor(window.innerHeight * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize)

    let frameId = 0
    const render = (time: number) => {
      const cssWidth = window.innerWidth
      const cssHeight = window.innerHeight
      context.clearRect(0, 0, cssWidth, cssHeight)

      const loadedSprites = loadedSpritesRef.current
      const elapsed = performance.now() - stateStartedAtRef.current

      if (loadedSprites) {
        drawSpriteFrame(context, loadedSprites, stateRef.current, elapsed, cssWidth, cssHeight)
      } else {
        drawHamster(context, stateRef.current, time)
      }

      frameId = window.requestAnimationFrame(render)
    }

    frameId = window.requestAnimationFrame(render)

    return () => {
      window.removeEventListener('resize', resize)
      window.cancelAnimationFrame(frameId)
    }
  }, [])

  // Samples a small block of canvas pixels around the pointer so the hamster is
  // only grabbable on its visible silhouette, not on the window's empty margins.
  const isPointOnHamsterPixel = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    const context = contextRef.current
    if (!canvas || !context) return true

    const dpr = window.devicePixelRatio || 1
    const radius = Math.ceil(HIT_SAMPLE_RADIUS_CSS_PX * dpr)
    const left = Math.max(0, Math.round(clientX * dpr) - radius)
    const top = Math.max(0, Math.round(clientY * dpr) - radius)
    const width = Math.min(canvas.width - left, radius * 2 + 1)
    const height = Math.min(canvas.height - top, radius * 2 + 1)
    if (width <= 0 || height <= 0) return false

    const pixels = context.getImageData(left, top, width, height).data
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] > HIT_ALPHA_THRESHOLD) return true
    }

    return false
  }

  const updateCursor = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas || isWindowDraggingRef.current) return

    canvas.style.cursor = isPointOnHamsterPixel(event.clientX, event.clientY) ? 'grab' : 'default'
  }

  const startWindowDrag = async (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || isWindowDraggingRef.current) return
    if (!isPointOnHamsterPixel(event.clientX, event.clientY)) return

    isWindowDraggingRef.current = true
    const dragId = currentDragIdRef.current + 1
    currentDragIdRef.current = dragId
    dragCallbacksRef.current.onWindowDragStart()

    // Only pointerup may finish the drag from the DOM side. pointercancel fires
    // immediately when the native drag steals pointer capture (tao calls
    // ReleaseCapture before WM_NCLBUTTONDOWN), so it must not end the carry.
    window.addEventListener('pointerup', () => finishWindowDrag(dragId), { once: true })

    try {
      void watchWindowDragRelease(dragId)
      // startDragging resolves once the OS drag begins (PostMessage on Windows),
      // not when it ends — the drag-release watcher reports the actual end.
      await getHamsterWindow().startDragging()
    } catch (error) {
      console.error('Could not start native window drag.', error)
      finishWindowDrag(dragId)
    }
  }

  return (
    <canvas
      ref={canvasRef}
      className="hamster-canvas"
      onPointerDown={(event) => void startWindowDrag(event)}
      onPointerMove={updateCursor}
    />
  )
}
