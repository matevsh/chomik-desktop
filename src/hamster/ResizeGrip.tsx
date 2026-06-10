import { useRef, useState, type PointerEvent } from 'react'
import { LogicalSize } from '@tauri-apps/api/dpi'
import { getHamsterWindow, saveWindowSize } from '../tauriBridge'

export const MIN_WINDOW_SIZE = 96
export const MAX_WINDOW_SIZE = 512

interface ResizeSession {
  pointerId: number
  startX: number
  startY: number
  startSize: number
}

export function ResizeGrip() {
  const sessionRef = useRef<ResizeSession | null>(null)
  const pendingSizeRef = useRef<number | null>(null)
  const isApplyingRef = useRef(false)
  const [isResizing, setIsResizing] = useState(false)

  // setSize is async IPC; coalescing pointer moves into "latest wins" keeps the
  // resize smooth without queueing a call per event.
  const applySize = (size: number) => {
    pendingSizeRef.current = size
    if (isApplyingRef.current) return

    isApplyingRef.current = true
    void flushPendingSize()
  }

  const flushPendingSize = async () => {
    try {
      while (pendingSizeRef.current !== null) {
        const size = pendingSizeRef.current
        pendingSizeRef.current = null
        await getHamsterWindow().setSize(new LogicalSize(size, size))
      }
    } catch (error) {
      console.error('Could not resize window.', error)
      pendingSizeRef.current = null
    } finally {
      isApplyingRef.current = false
    }
  }

  const sizeFromPointer = (session: ResizeSession, event: PointerEvent<HTMLDivElement>) => {
    const delta = Math.max(event.screenX - session.startX, event.screenY - session.startY)
    return clampWindowSize(session.startSize + delta)
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || sessionRef.current) return

    event.currentTarget.setPointerCapture(event.pointerId)
    sessionRef.current = {
      pointerId: event.pointerId,
      startX: event.screenX,
      startY: event.screenY,
      startSize: window.innerWidth,
    }
    setIsResizing(true)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const session = sessionRef.current
    if (!session || event.pointerId !== session.pointerId) return

    applySize(sizeFromPointer(session, event))
  }

  const endResize = (event: PointerEvent<HTMLDivElement>) => {
    const session = sessionRef.current
    if (!session || event.pointerId !== session.pointerId) return

    sessionRef.current = null
    setIsResizing(false)

    const size = sizeFromPointer(session, event)
    applySize(size)
    saveWindowSize(size, size).catch((error) => console.error('Could not persist window size.', error))
  }

  return (
    <div
      className={`hamster-resize-grip${isResizing ? ' is-resizing' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endResize}
      onPointerCancel={endResize}
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16" width="16" height="16">
        <path d="M13 7 7 13M13 11l-2 2" />
      </svg>
    </div>
  )
}

function clampWindowSize(size: number) {
  return Math.round(Math.min(MAX_WINDOW_SIZE, Math.max(MIN_WINDOW_SIZE, size)))
}
