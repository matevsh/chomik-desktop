import type { HamsterState } from '../types'

const priorities: Record<HamsterState, number> = {
  carriedStart: 100,
  carried: 100,
  carriedEnd: 100,
  eating: 90,
  dragHover: 80,
  screenshot: 70,
  typing: 60,
  music: 50,
  sleeping: 40,
  random: 20,
  idle: 10,
}

export class HamsterStateMachine {
  current: HamsterState = 'idle'
  private lockedUntil = 0

  request(nextState: HamsterState, lockDurationMs = 0) {
    const now = performance.now()
    const isLocked = now < this.lockedUntil

    if (isLocked && priorities[nextState] < priorities[this.current]) {
      return false
    }

    this.current = nextState
    this.lockedUntil = lockDurationMs > 0 ? now + lockDurationMs : 0
    return true
  }
}
