import { ArrowRight, Settings2, Volume2, VolumeX, ArrowLeft } from 'lucide-react'
import { motion } from 'framer-motion'
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { inputs, stick } from '../game/controls'
import { getRide, subscribeRide, toggleRide } from '../game/ride'
import { traffic } from './ambience'

export function Entry({ orbit, reduced, toggleMotion, change, busy, hidden, toggleHud, night, toggleNight, rain, toggleRain }: {
  hidden:boolean; toggleHud:()=>void; night:boolean; toggleNight:()=>void; rain:boolean; toggleRain:()=>void
  busy: boolean
  orbit: boolean; reduced: boolean; toggleMotion: () => void; change: () => void
}) {
  const audio = useRef<AudioContext | null>(null)
  const [sound, setSound] = useState(false)
  const [settings, setSettings] = useState(false)
  const [error,setError] = useState(false)
  const rideView = useSyncExternalStore(subscribeRide, getRide)
  useEffect(()=>{
    const close = (e:KeyboardEvent)=>{ if(e.key==='Escape') setSettings(false) }
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[])
  useEffect(() => () => { void audio.current?.close() }, [])
  useEffect(()=>{
    if (sound && orbit && audio.current) return traffic(audio.current)
  },[sound,orbit])

  function aim(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left - rect.width / 2) / (rect.width / 2)
    const y = (event.clientY - rect.top - rect.height / 2) / (rect.height / 2)
    const length = Math.hypot(x, y) || 1
    const limit = Math.min(1, length)
    stick.x = x / length * limit
    stick.y = -y / length * limit
    event.currentTarget.style.setProperty('--x', `${stick.x * 32}px`)
    event.currentTarget.style.setProperty('--y', `${-stick.y * 32}px`)
  }
  function chime() {
    const ctx = audio.current ??= new AudioContext()
    void ctx.resume()
    for (const frequency of [330, 495, 660]) {
      const tone = ctx.createOscillator()
      const gain = ctx.createGain()
      tone.frequency.value = frequency
      gain.gain.value = 0.035
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1)
      tone.connect(gain).connect(ctx.destination)
      tone.start()
      tone.stop(ctx.currentTime + 1)
    }
  }
  if (hidden) return <button className="absolute top-3 right-3 z-30 min-h-11 cursor-pointer rounded bg-midnight/75 px-3 text-xs opacity-60 hover:opacity-100" onClick={toggleHud}>Show HUD</button>
  return <motion.div inert={busy} initial={{opacity: 0}} animate={{opacity: busy ? 0 : 1}}
    transition={{duration: reduced ? 0 : 0.35}}
    className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-[5vmin] [&_button]:pointer-events-auto [&_button]:cursor-pointer"
    style={{background: orbit ? undefined : 'linear-gradient(90deg,#07131def,transparent 85%),linear-gradient(0deg,#111318,transparent 55%)'}}>
    <div className="relative flex items-center gap-2">
      <span className="mr-auto rounded bg-midnight/80 px-3 py-2 font-mono text-xs tracking-widest text-electric">BLEU</span>
      <button className="rounded-full bg-midnight/80 p-3" aria-label="City ambience and interface sounds" aria-pressed={sound}
        onClick={() => { if (!sound) chime(); setSound(!sound) }}>
        {sound ? <Volume2/> : <VolumeX/>}
      </button>
      <button className="rounded-full bg-midnight/80 p-3" aria-label="Settings" aria-expanded={settings}
        onClick={() => setSettings(!settings)}><Settings2/></button>
      {settings && <motion.section initial={{opacity:0}} animate={{opacity:1}} transition={{duration:reduced?0:.15}}
        className="pointer-events-auto absolute top-full right-0 z-10 mt-2 grid max-h-[70dvh] w-[min(90vw,300px)] gap-4 overflow-auto rounded-xl border border-white/15 bg-midnight/95 p-5 text-sm shadow-xl backdrop-blur">
        <strong className="font-mono tracking-widest text-electric">SETTINGS</strong>
        <label><input type="checkbox" checked={night} onChange={toggleNight}/> Hold night</label>
        <label><input type="checkbox" checked={rain} onChange={toggleRain}/> Rain</label>
        <label><input type="checkbox" checked={reduced} onChange={toggleMotion}/> Reduce motion</label>
        {document.fullscreenEnabled && <button className="rounded bg-graphite p-2" onClick={async()=>{
          try {
            if(document.fullscreenElement) await document.exitFullscreen()
            else await document.documentElement.requestFullscreen()
            setError(false)
          } catch { setError(true) }
        }}>Toggle fullscreen</button>}
        {error && <span role="alert" className="text-signal">Fullscreen unavailable in this window.</span>}
        {orbit && <button className="rounded bg-graphite p-2" onClick={()=>{setSettings(false);toggleHud()}}>Hide HUD · H</button>}
        <p className="text-xs leading-5">WASD / arrows · Move, or steer the mount<br/>Shift · Sprint / Space · Jump<br/>Enter or hold Alt · Ride, drive, or step out<br/><span className="mouse-help">Double-click · Look with the mouse<br/>Esc · Free the cursor / </span>Pinch or scroll · Zoom<br/>M · Map / E · Inspect / H · HUD<br/><span className="touch-note">Drag the stick to move. Drag the city to look. Pinch to zoom.</span></p>
      </motion.section>}
    </div>
    <div>
      {!orbit && <>
        <h1 className="text-[min(17vw,24vh)] leading-[.85] font-black tracking-[-.08em] italic">BLEU</h1>
        <p className="my-[4vmin] text-lg">Walk the fort, the harbor, and the courtyard.</p>
      </>}
      <button onClick={() => { setSettings(false); if (sound) chime(); change() }}
        className={`flex items-center gap-3 rounded px-4 py-3 font-bold ${orbit?'bg-midnight/85 text-xs hover:text-electric':'bg-active text-midnight hover:bg-cloud'}`}>
        {orbit ? <><ArrowLeft/> Main menu</> : <>Begin <ArrowRight/></>}
      </button>
      {orbit && <>
        <p className="mt-2 max-w-sm text-[10px] leading-4 text-muted">Map: Fort Royale by amogusstrikesback2, CC BY 4.0<br/>Character: Mixamo<br/>Horse: kenchoo, CC BY-NC-SA 4.0<br/>Horse sounds: BigSoundBank, CC0<br/>Footsteps: BigSoundBank, CC0<br/>Water: BigSoundBank, CC0<br/>Swim and boat motor: Freesound, CC0<br/>Boat: Firdaus Sahak, CC BY 4.0<br/>Backdrop: Quaternius, CC0</p>
        <p className="key-hint mt-2 w-fit rounded bg-midnight/85 p-2 text-xs">Double-click · Look / M · Map / E · Inspect / H · HUD{rideView.near || rideView.driving ? rideView.driving ? `  ·  Enter or hold Alt · Step out${rideView.mount === 'horse' ? ' / Space · Jump' : ''}` : `  ·  Enter or hold Alt · ${rideView.mount === 'horse' ? 'Ride' : rideView.mount === 'boat' ? 'Board' : 'Drive'}` : ''}</p>
        <p className="touch-note mt-2 max-w-xs text-[10px] leading-4 text-cloud/80">Drag the stick to move. Drag the city to look. Pinch to zoom.</p>
        <div className="touch-controls mt-2 items-end justify-between gap-3">
          <div className="pointer-events-auto relative size-28 touch-none rounded-full border border-white/20 bg-midnight/55"
            aria-label="Move"
            onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); aim(event) }}
            onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) aim(event) }}
            onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}
            onLostPointerCapture={event => { stick.x = 0; stick.y = 0; event.currentTarget.style.setProperty('--x','0px'); event.currentTarget.style.setProperty('--y','0px') }}>
            <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[10px] tracking-widest text-cloud/80">MOVE</span>
            <span className="absolute top-8 left-8 size-12 rounded-full bg-cloud/85" style={{translate:'var(--x,0px) var(--y,0px)'}}/>
          </div>
          <div className="pointer-events-auto flex items-end gap-2">
            {(rideView.near || rideView.driving) && <button className="mb-3 h-14 rounded-full bg-active px-4 font-bold text-midnight"
              onClick={toggleRide}>{rideView.driving ? 'Walk' : rideView.mount === 'horse' ? 'Ride' : rideView.mount === 'boat' ? 'Board' : 'Drive'}</button>}
            {['ShiftLeft','Space'].map((code,i)=>
              <button key={code} className="size-14 touch-none rounded-full bg-midnight/80 text-xs select-none"
                onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId); inputs.add(code)}}
                onPointerUp={event=>{ if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}
                onPointerCancel={()=>inputs.delete(code)}
                onLostPointerCapture={()=>inputs.delete(code)}>
                {['Run','Jump'][i]}
              </button>)}
          </div>
        </div>
      </>}
    </div>
  </motion.div>
}
