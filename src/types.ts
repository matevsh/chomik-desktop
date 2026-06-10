export type HamsterState =
  | 'idle'
  | 'random'
  | 'carriedStart'
  | 'carried'
  | 'carriedEnd'
  | 'dragHover'
  | 'eating'
  | 'typing'
  | 'music'
  | 'screenshot'
  | 'sleeping'

export type SystemEventKind = 'idle' | 'typing' | 'screenshot' | 'fullscreen' | 'music'

export interface SystemEvent {
  kind: SystemEventKind
  active: boolean
}

export interface AppConfig {
  windowPosition: { x: number; y: number } | null
  windowSize: { width: number; height: number } | null
  autostart: boolean
  targetFolder: string
  soundEnabled: boolean
}

export interface MoveResult {
  moved: Array<{ from: string; to: string }>
  targetFolder: string
}
