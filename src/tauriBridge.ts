import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { getCurrentWindow, type DragDropEvent } from '@tauri-apps/api/window'
import type { AppConfig, MoveResult, SystemEvent } from './types'

export interface WindowDragReleasedEvent {
  dragId: number
}

export function getHamsterWindow() {
  return getCurrentWindow()
}

export function loadConfig() {
  return invoke<AppConfig>('load_config')
}

export function saveWindowPosition(x: number, y: number) {
  return invoke<void>('save_window_position', { x, y })
}

export function saveWindowSize(width: number, height: number) {
  return invoke<void>('save_window_size', { width, height })
}

export function moveDroppedFiles(paths: string[]) {
  return invoke<MoveResult>('move_dropped_files', { paths })
}

export function watchWindowDragRelease(dragId: number) {
  return invoke<void>('watch_window_drag_release', { dragId })
}

export function listenForSystemEvents(callback: (event: SystemEvent) => void) {
  return listen<SystemEvent>('hamster://system-event', (event) => callback(event.payload))
}

export function listenForAbout(callback: () => void) {
  return listen('hamster://about', callback)
}

export function listenForWindowDragRelease(callback: (event: WindowDragReleasedEvent) => void) {
  return listen<WindowDragReleasedEvent>('hamster://window-drag-released', (event) => callback(event.payload))
}

export interface DragPoint {
  x: number
  y: number
}

export async function listenForDroppedFiles(handlers: {
  onEnter: (paths: string[], position: DragPoint) => void
  onHover: (position: DragPoint) => void
  onLeave: () => void
  onDrop: (paths: string[], position: DragPoint) => Promise<void>
}): Promise<UnlistenFn> {
  return getCurrentWindow().onDragDropEvent((event) => {
    const payload = event.payload
    logDragDropEvent(payload)

    if (payload.type === 'enter') handlers.onEnter(payload.paths, payload.position)
    else if (payload.type === 'over') handlers.onHover(payload.position)
    else if (payload.type === 'leave') handlers.onLeave()
    else void handlers.onDrop(payload.paths, payload.position)
  })
}

function logDragDropEvent(payload: DragDropEvent) {
  if (!import.meta.env.DEV) return

  const pathCount = 'paths' in payload ? payload.paths.length : 0
  console.debug('[hamster:dnd]', payload.type, { pathCount, position: 'position' in payload ? payload.position : null })
}
