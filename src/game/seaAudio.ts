// Shore, swim, rain, wading, and boat recordings. Silent until a click or key unlocks audio.

import { position } from './locations'
import { getRide, ride } from './ride'
import { cityActive, clearWater, swimmingAt } from './world/cityCollision'

const files = {
  waves: '/sounds/sea/waves.mp3',
  rain: '/sounds/sea/rain.mp3',
  splashIn: '/sounds/sea/splash-in.mp3',
  splashA: '/sounds/sea/splash-1.mp3',
  splashB: '/sounds/sea/splash-2.mp3',
  swim: '/sounds/sea/swim.mp3',
  swimCalm: '/sounds/sea/swim-calm.mp3',
  wade: '/sounds/sea/wade.mp3',
  idle: '/sounds/boat/idle.mp3',
  motor: '/sounds/boat/motor.mp3',
  hull: '/sounds/boat/hull.mp3',
} as const

type Clip = keyof typeof files
type Loop = { source: AudioBufferSourceNode; gain: GainNode }

let shared: AudioContext | null = null
let buffers: Partial<Record<Clip, AudioBuffer>> = {}
let loading: Promise<void> | null = null
const loops: Partial<Record<Clip, Loop | null>> = {}
let shore = 0
let shoreAt = 0
let wasSwimming = false
let wasDrivingBoat = false
let hushSplashUntil = 0

export const waterNote = { swimming: false, moving: false, effort: 0, y: 1.12, wading: false }

function ctx() {
  const audio = shared ??= new AudioContext()
  void audio.resume()
  return audio
}

function load() {
  if (loading) return loading
  const audio = ctx()
  loading = Promise.all((Object.keys(files) as Clip[]).map(async clip => {
    const response = await fetch(files[clip])
    const data = await response.arrayBuffer()
    buffers[clip] = await audio.decodeAudioData(data.slice(0))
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

function play(clip: Clip, gain: number, rate = 1) {
  const buffer = buffers[clip]
  if (!buffer) {
    void load()
    return
  }
  const audio = ctx()
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = rate
  const amp = audio.createGain()
  amp.gain.value = gain
  source.connect(amp).connect(audio.destination)
  source.start()
}

function startLoop(clip: Clip): Loop | null {
  const buffer = buffers[clip]
  if (!buffer) {
    void load()
    return null
  }
  const audio = ctx()
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const gain = audio.createGain()
  gain.gain.value = 0
  source.connect(gain).connect(audio.destination)
  source.start()
  return { source, gain }
}

function setLoop(clip: Clip, level: number, rate: number) {
  const current = loops[clip] ?? null
  if (level <= 0.001) {
    if (!current) return
    const now = current.gain.context.currentTime
    current.gain.gain.setTargetAtTime(0, now, 0.08)
    const dying = current
    loops[clip] = null
    window.setTimeout(() => {
      try { dying.source.stop() } catch { /* already stopped */ }
    }, 360)
    return
  }
  const active = current ?? startLoop(clip)
  if (!active) return
  loops[clip] = active
  const now = active.gain.context.currentTime
  active.gain.gain.setTargetAtTime(level, now, 0.1)
  active.source.playbackRate.setTargetAtTime(rate, now, 0.12)
}

function silence() {
  for (const clip of Object.keys(files) as Clip[]) setLoop(clip, 0, 1)
}

function shoreAmount(x: number, z: number) {
  if (clearWater(x, z)) return 1
  let best = 0
  for (const radius of [0.5, 1.2, 2.2, 3.4]) {
    for (let i = 0; i < 6; i++) {
      const yaw = i * Math.PI / 3
      if (clearWater(x + Math.sin(yaw) * radius, z + Math.cos(yaw) * radius)) {
        best = Math.max(best, 1 - radius / 4)
      }
    }
  }
  return best
}

export function noteWater(swimming: boolean, moving: boolean, effort: number, y: number, wading: boolean) {
  waterNote.swimming = swimming
  waterNote.moving = moving
  waterNote.effort = effort
  waterNote.y = y
  waterNote.wading = wading
}

export function boatBoard() {
  unlock()
  hushSplashUntil = performance.now() + 500
  play('splashB', 0.42, 0.96)
  play('hull', 0.22, 1)
}

export function boatLeave(intoWater: boolean) {
  unlock()
  hushSplashUntil = performance.now() + 500
  play(intoWater ? 'splashIn' : 'splashA', intoWater ? 0.5 : 0.38, 1.02)
}

export function tickSea(raining: boolean, active: boolean) {
  if (!active || !cityActive() || document.hidden) {
    wasDrivingBoat = false
    silence()
    return
  }
  void load()
  const now = performance.now()
  if (now >= shoreAt) {
    shore = shoreAmount(position.x, position.z)
    shoreAt = now + 160
  }
  const swimming = waterNote.swimming
  const driving = getRide().driving && getRide().mount === 'boat'
  if (driving && !wasDrivingBoat) boatBoard()
  if (!driving && wasDrivingBoat) boatLeave(swimming || swimmingAt(position.x, position.z, waterNote.y))
  wasDrivingBoat = driving
  if (now >= hushSplashUntil) {
    if (swimming && !wasSwimming) play('splashIn', 0.52, 0.94 + Math.random() * 0.08)
    if (!swimming && wasSwimming) play('splashA', 0.36, 1.04)
  }
  wasSwimming = swimming
  setLoop('waves', shore * (swimming || driving ? 0.22 : 0.34), swimming ? 1.04 : 1)
  setLoop('rain', raining ? 0.3 : 0, 1)

  const stroke = swimming && waterNote.moving
  setLoop('swim', stroke ? 0.26 + waterNote.effort * 0.16 : 0, 0.92 + waterNote.effort * 0.2)
  setLoop('swimCalm', swimming && !waterNote.moving ? 0.14 : 0, 1)
  setLoop('wade', waterNote.wading && waterNote.moving ? 0.28 + waterNote.effort * 0.1 : 0, 0.94 + waterNote.effort * 0.16)

  const pace = Math.min(1, Math.abs(ride.speed) / 1.15)
  setLoop('idle', driving && pace < 0.18 ? 0.2 * (1 - pace / 0.18) : 0, 0.96)
  setLoop('motor', driving ? 0.08 + pace * 0.34 : 0, 0.86 + pace * 0.42)
  setLoop('hull', driving ? 0.08 + pace * 0.22 : 0, 0.94 + pace * 0.18)
}
