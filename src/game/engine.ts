// Truck engine. Independent of the ambience mute control, and silent unless driving.

type Rig = {
  ctx: AudioContext
  noise: AudioBufferSourceNode
  low: OscillatorNode
  mid: OscillatorNode
  gain: GainNode
  filter: BiquadFilterNode
}

let shared: AudioContext | null = null
let rig: Rig | null = null
let live = false

function build(ctx: AudioContext): Rig {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  const exhaust = ctx.createGain()
  exhaust.gain.value = 0.45
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 170
  const low = ctx.createOscillator()
  low.type = 'sawtooth'
  low.frequency.value = 44
  const mid = ctx.createOscillator()
  mid.type = 'triangle'
  mid.frequency.value = 88
  const tone = ctx.createGain()
  tone.gain.value = 0.18
  const gain = ctx.createGain()
  gain.gain.value = 0
  noise.connect(exhaust).connect(filter)
  low.connect(tone)
  mid.connect(tone)
  tone.connect(filter)
  filter.connect(gain).connect(ctx.destination)
  noise.start()
  low.start()
  mid.start()
  return { ctx, noise, low, mid, gain, filter }
}

export function engineDrive(on: boolean) {
  if (!on) {
    if (!rig || !live) return
    live = false
    const { ctx, gain, noise, low, mid } = rig
    const now = ctx.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0, now, 0.06)
    const stopAt = now + 0.35
    noise.stop(stopAt)
    low.stop(stopAt)
    mid.stop(stopAt)
    rig = null
    return
  }
  const ctx = shared ??= new AudioContext()
  void ctx.resume()
  if (!live) {
    rig = build(ctx)
    live = true
    rig.gain.gain.setTargetAtTime(0.05, ctx.currentTime, 0.1)
  }
}

export function engineRev(speed: number) {
  if (!rig || !live) return
  const pace = Math.min(1, Math.abs(speed) / 1.75)
  const now = rig.ctx.currentTime
  rig.low.frequency.setTargetAtTime(42 + pace * 78, now, 0.08)
  rig.mid.frequency.setTargetAtTime(84 + pace * 150, now, 0.08)
  rig.filter.frequency.setTargetAtTime(150 + pace * 560, now, 0.1)
  rig.gain.gain.setTargetAtTime(0.05 + pace * 0.08, now, 0.08)
}
