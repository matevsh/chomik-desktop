import { afterEach, describe, expect, it, vi } from 'vitest'
import { HamsterStateMachine } from './stateMachine'

describe('HamsterStateMachine', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('accepts a higher-priority state while locked', () => {
    vi.spyOn(performance, 'now').mockReturnValue(100)
    const machine = new HamsterStateMachine()

    expect(machine.request('typing', 2_000)).toBe(true)
    expect(machine.request('eating')).toBe(true)
    expect(machine.current).toBe('eating')
  })

  it('rejects a lower-priority state until the lock expires', () => {
    const now = vi.spyOn(performance, 'now')
    now.mockReturnValue(100)
    const machine = new HamsterStateMachine()

    expect(machine.request('eating', 2_000)).toBe(true)
    now.mockReturnValue(500)
    expect(machine.request('idle')).toBe(false)
    expect(machine.current).toBe('eating')

    now.mockReturnValue(2_101)
    expect(machine.request('idle')).toBe(true)
    expect(machine.current).toBe('idle')
  })
})
