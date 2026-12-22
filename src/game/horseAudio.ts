// Real horse recordings. Silent until the horse is nearby or mounted.

const files = {
  walk: '/sounds/horse/walk.mp3',
  gallop: '/sounds/horse/gallop.mp3',
  neigh: '/sounds/horse/neigh.mp3',
  neighLong: '/sounds/horse/neigh-long.mp3',
  snort: '/sounds/horse/snort.mp3',
  land: '/sounds/horse/land.mp3',
} as const

type Clip = keyof typeof files

let shared: AudioContext | null = null
let buffers: Partial<Record<Clip, AudioBuffer>> = {}
let loading: Promise<void> | null = null
let near = false
let mounted = false
let callAt = 0
let walkLoop: Loop | null = null
let gallopLoop: Loop | null = null

type Loop = { source: AudioBufferSourceNode; gain: GainNode }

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

function loop(clip: Clip): Loop | null {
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

function setLoop(current: Loop | null, clip: Clip, level: number, rate: number) {
  if (level <= 0.001) {
    if (!current) return null
    const now = current.gain.context.currentTime
    current.gain.gain.setTargetAtTime(0, now, 0.05)
    const dying = current
    window.setTimeout(() => {
      try { dying.source.stop() } catch { /* already stopped */ }
    }, 280)
    return null
  }
  const active = current ?? loop(clip)
  if (!active) return null
  const now = active.gain.context.currentTime
  active.gain.gain.setTargetAtTime(level, now, 0.06)
  active.source.playbackRate.setTargetAtTime(rate, now, 0.08)
  return active
}

function unlock() {
  void ctx().resume()
  void load()
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { once: true })
  window.addEventListener('keydown', unlock, { once: true })
}

export function horsePresence(isNear: boolean, isMounted: boolean) {
  near = isNear
  mounted = isMounted
  if (!near && !mounted) {
    walkLoop = setLoop(walkLoop, 'walk', 0, 1)
    gallopLoop = setLoop(gallopLoop, 'gallop', 0, 1)
    return
  }
  void load()
  const audio = ctx()
  if (audio.currentTime >= callAt) {
    play(Math.random() > 0.45 ? 'snort' : 'neigh', mounted ? 0.42 : 0.22, 0.96 + Math.random() * 0.08)
    callAt = audio.currentTime + (mounted ? 4.5 : 7) + Math.random() * 4
  }
}

export function horseMount(on: boolean) {
  mounted = on
  if (!on) {
    walkLoop = setLoop(walkLoop, 'walk', 0, 1)
    gallopLoop = setLoop(gallopLoop, 'gallop', 0, 1)
    return
  }
  unlock()
  play('neighLong', 0.5)
  callAt = ctx().currentTime + 5
}

export function horsePace(speed: number, grounded: boolean) {
  if (!mounted) return
  const pace = Math.abs(speed)
  const moving = grounded && pace > 0.03
  const gallopMix = moving ? Math.min(1, Math.max(0, (pace - 0.42) / 0.7)) : 0
  const walkMix = moving ? 1 - gallopMix : 0
  walkLoop = setLoop(walkLoop, 'walk', walkMix * 0.62, 0.82 + Math.min(1, pace / 0.7) * 0.38)
  gallopLoop = setLoop(gallopLoop, 'gallop', gallopMix * 0.7, 0.9 + Math.min(1, pace / 1.4) * 0.28)
  horsePresence(true, true)
}

export function horseJump() {
  if (!mounted) return
  play('snort', 0.4, 1.05)
  play('neigh', 0.28, 1.08)
}

export function horseLand() {
  if (!mounted) return
  play('land', 0.7, 0.92)
  play('snort', 0.22, 0.9)
}
