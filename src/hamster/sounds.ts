type ActionSound = 'eat' | 'success' | 'wake' | 'error'

const profiles: Record<ActionSound, { frequency: number; duration: number; type: OscillatorType }> = {
  eat: { frequency: 180, duration: 0.16, type: 'triangle' },
  success: { frequency: 520, duration: 0.12, type: 'sine' },
  wake: { frequency: 420, duration: 0.1, type: 'sine' },
  error: { frequency: 110, duration: 0.18, type: 'sawtooth' },
}

export function playActionSound(sound: ActionSound) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return

  const profile = profiles[sound]
  const context = new AudioContextClass()
  const oscillator = context.createOscillator()
  const gain = context.createGain()

  oscillator.frequency.value = profile.frequency
  oscillator.type = profile.type
  gain.gain.setValueAtTime(0.0001, context.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.055, context.currentTime + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + profile.duration)

  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start()
  oscillator.stop(context.currentTime + profile.duration)
  window.setTimeout(() => void context.close(), (profile.duration + 0.1) * 1000)
}
