import { useEffect, useRef, useState } from 'react'
import { playActionSound } from './sounds'
import { HamsterStateMachine } from './stateMachine'
import type { HamsterState, MoveResult, SystemEvent, SystemEventKind } from '../types'

const EATING_DURATION_MS = 3200
const CARRIED_START_DURATION_MS = Math.ceil((5 / 24) * 1000)
const CARRIED_END_DURATION_MS = Math.ceil((15 / 24) * 1000)

const randomAnimations: HamsterState[] = ['random', 'music', 'typing', 'screenshot']

const systemEventPolicies: Partial<
  Record<SystemEventKind, { state: HamsterState; durationMs?: number; sound?: Parameters<typeof playActionSound>[0] }>
> = {
  idle: { state: 'sleeping' },
  typing: { state: 'typing', durationMs: 2200 },
  music: { state: 'music', durationMs: 5000 },
  screenshot: { state: 'screenshot', durationMs: 2500, sound: 'wake' },
}

interface HamsterControllerOptions {
  moveDroppedFiles: (paths: string[]) => Promise<MoveResult>
}

export function useHamsterController({ moveDroppedFiles }: HamsterControllerOptions) {
  const machineRef = useRef(new HamsterStateMachine())
  const isEatingRef = useRef(false)
  const isCarriedRef = useRef(false)
  const eatingResetTimerRef = useRef<number | null>(null)
  const carriedStartTimerRef = useRef<number | null>(null)
  const carriedEndTimerRef = useRef<number | null>(null)
  const [state, setState] = useState<HamsterState>('idle')

  useEffect(() => {
    return () => {
      if (eatingResetTimerRef.current !== null) window.clearTimeout(eatingResetTimerRef.current)
      if (carriedStartTimerRef.current !== null) window.clearTimeout(carriedStartTimerRef.current)
      if (carriedEndTimerRef.current !== null) window.clearTimeout(carriedEndTimerRef.current)
    }
  }, [])

  const requestState = (nextState: HamsterState, durationMs?: number) => {
    const accepted = machineRef.current.request(nextState, durationMs)
    if (accepted) setState(machineRef.current.current)
  }

  const playRandomAnimation = () => {
    if (isCarriedRef.current) return

    const nextState = randomAnimations[Math.floor(Math.random() * randomAnimations.length)]
    requestState(nextState, 3500 + Math.random() * 4500)
  }

  const handleSystemEvent = (event: SystemEvent) => {
    if (isCarriedRef.current) return

    const policy = systemEventPolicies[event.kind]
    if (!policy) return

    if (!event.active) {
      if (!isEatingRef.current && machineRef.current.current === policy.state) requestState('idle')
      return
    }

    requestState(policy.state, policy.durationMs)
    if (policy.sound) playActionSound(policy.sound)
  }

  const handleDragEnter = (paths: string[]) => {
    // Windows can emit enter before over; switching here makes hover feedback immediate.
    if (paths.length > 0 && !isCarriedRef.current) requestState('dragHover')
  }

  const handleDragHover = () => {
    if (isCarriedRef.current) return
    requestState('dragHover')
  }

  const handleDragLeave = () => {
    if (!isEatingRef.current && !isCarriedRef.current) requestState('idle')
  }

  const handleDrop = async (paths: string[]) => {
    if (isCarriedRef.current) return

    isEatingRef.current = true
    requestState('eating', EATING_DURATION_MS)
    playActionSound('eat')

    try {
      const result = await moveDroppedFiles(paths)
      logDropResult(result)
      playActionSound('success')
    } catch (error) {
      console.error('[hamster:dnd] could not move dropped files', error)
      playActionSound('error')
    } finally {
      if (eatingResetTimerRef.current !== null) window.clearTimeout(eatingResetTimerRef.current)
      eatingResetTimerRef.current = window.setTimeout(() => {
        isEatingRef.current = false
        requestState('idle')
      }, EATING_DURATION_MS + 32)
    }
  }

  const handleWindowDragStart = () => {
    isCarriedRef.current = true
    if (carriedStartTimerRef.current !== null) window.clearTimeout(carriedStartTimerRef.current)
    if (carriedEndTimerRef.current !== null) window.clearTimeout(carriedEndTimerRef.current)

    requestState('carriedStart', CARRIED_START_DURATION_MS)
    carriedStartTimerRef.current = window.setTimeout(() => {
      if (isCarriedRef.current) requestState('carried')
    }, CARRIED_START_DURATION_MS)
  }

  const handleWindowDragEnd = () => {
    if (!isCarriedRef.current) return

    isCarriedRef.current = false
    if (carriedStartTimerRef.current !== null) window.clearTimeout(carriedStartTimerRef.current)

    requestState('carriedEnd', CARRIED_END_DURATION_MS)
    if (carriedEndTimerRef.current !== null) window.clearTimeout(carriedEndTimerRef.current)
    carriedEndTimerRef.current = window.setTimeout(() => {
      requestState('idle')
    }, CARRIED_END_DURATION_MS + 32)
  }

  return {
    state,
    playRandomAnimation,
    handleSystemEvent,
    handleDragEnter,
    handleDragHover,
    handleDragLeave,
    handleDrop,
    handleWindowDragStart,
    handleWindowDragEnd,
  }
}

function logDropResult(result: MoveResult) {
  if (!import.meta.env.DEV) return

  console.debug('[hamster:dnd] moved files', {
    movedCount: result.moved.length,
    targetFolder: result.targetFolder,
  })
}
