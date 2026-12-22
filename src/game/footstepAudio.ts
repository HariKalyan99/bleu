// Recorded footsteps. Silent while standing, airborne, or riding.

import type { FootSurface } from './world/cityCollision'

const banks = {
  grass: ['grass-1', 'grass-2', 'grass-3', 'grass-4', 'grass-5', 'grass-6'],
  grassRun: ['grass-run-1', 'grass-run-2', 'grass-run-3', 'grass-run-4', 'grass-run-5'],
  wood: ['wood-1', 'wood-2', 'wood-3', 'wood-4', 'wood-5', 'wood-6', 'wood-7'],
  stone: ['stone-1', 'stone-2', 'stone-3', 'stone-4', 'stone-5', 'stone-6'],
} as const

type Bank = keyof typeof banks

let shared: AudioContext | null = null
let buffers: Record<string, AudioBuffer> = {}
let loading: Promise<void> | null = null
let nextAt = 0
let lastClip = ''
let wasGrounded = true

function ctx() {
  const audio = shared ??= new AudioContext()
  void audio.resume()
  return audio
}

function load() {
  if (loading) return loading
  const audio = ctx()
  const names = Object.values(banks).flat()
  loading = Promise.all(names.map(async name => {
    const response = await fetch(`/sounds/steps/${name}.mp3`)
    const data = await response.arrayBuffer()
    buffers[name] = await audio.decodeAudioData(data.slice(0))
  })).then(() => undefined).catch(() => {
    loading = null
  })
  return loading
}

function unlock() {
  void ctx().resume()
  void load()
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { once: true })
  window.addEventListener('keydown', unlock, { once: true })
}

function bankFor(surface: FootSurface, running: boolean): Bank {
  if (surface === 'wood') return 'wood'
  if (surface === 'stone') return 'stone'
  return running ? 'grassRun' : 'grass'
}

function play(surface: FootSurface, running: boolean, gain: number) {
  const bank = bankFor(surface, running)
  const choices: readonly string[] = banks[bank]
  let name = choices[Math.floor(Math.random() * choices.length)]
  if (name === lastClip && choices.length > 1) name = choices[(choices.indexOf(name) + 1) % choices.length]
  const buffer = buffers[name]
  if (!buffer) {
    void load()
    return
  }
  lastClip = name
  const audio = ctx()
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = (running ? 1.06 : 0.98) + Math.random() * 0.08
  const amp = audio.createGain()
  amp.gain.value = gain
  source.connect(amp).connect(audio.destination)
  source.start()
}

export function hushSteps() {
  nextAt = 0
  wasGrounded = true
}

export function characterSteps(moving: boolean, running: boolean, grounded: boolean, effort: number, surface: FootSurface) {
  const audio = shared
  const now = audio?.currentTime ?? 0
  if (!grounded) {
    wasGrounded = false
    nextAt = 0
    return
  }
  if (!wasGrounded) {
    wasGrounded = true
    play(surface, false, 0.42)
    nextAt = now + 0.28
  }
  if (!moving) {
    nextAt = 0
    return
  }
  void load()
  const clock = ctx().currentTime
  if (clock < nextAt) return
  const pace = Math.max(0.35, effort)
  play(surface, running, running ? 0.4 : 0.28 + pace * 0.08)
  nextAt = clock + (running ? 0.31 : 0.54 - pace * 0.06)
}
