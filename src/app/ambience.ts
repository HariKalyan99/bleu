// Filtered noise and a slow engine swell simulate distant traffic.
export function traffic(ctx:AudioContext) {
  const buffer = ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.frequency.value = 480
  const swell = ctx.createOscillator()
  swell.frequency.value = .083
  const depth = ctx.createGain()
  depth.gain.value = 275
  swell.connect(depth).connect(filter.frequency)
  const volume = ctx.createGain()
  volume.gain.value = 0
  const adjust = ()=>volume.gain.setTargetAtTime(document.hidden?0:.14,ctx.currentTime,.3)
  source.connect(filter).connect(volume).connect(ctx.destination)
  source.start()
  swell.start()
  adjust()
  document.addEventListener('visibilitychange',adjust)
  return ()=>{
    document.removeEventListener('visibilitychange',adjust)
    volume.gain.setTargetAtTime(0,ctx.currentTime,.025)
    source.stop(ctx.currentTime+.15)
    swell.stop(ctx.currentTime+.15)
  }
}
