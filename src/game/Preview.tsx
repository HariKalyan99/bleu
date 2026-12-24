import { Canvas, useFrame } from '@react-three/fiber'
import { Player } from './Player'
import { Drifter, drifterUrl } from './Drifter'
import { Horse, horseUrl } from './Horse'
import { Boat, boatUrl } from './Boat'
import { Navigation } from './Navigation'
import { character } from './controls'
import { position } from './locations'
import { useGLTF } from '@react-three/drei'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PCFSoftShadowMap, type DirectionalLight } from 'three'
import { Flyover, type Phase } from './Flyover'
import { Opening } from './Opening'
import { Entry } from '../app/Entry'
import { Beacons } from './Beacons'
import { ShipWays } from './ShipWays'
import { CityMap, cityUrl } from './world/CityMap'
import { cityFit } from './world/cityCollision'
import { Atmosphere } from './world/Atmosphere'
import { Backdrop, backdropUrls } from './world/Backdrop'
import { tickSea } from './seaAudio'

const compact = navigator.hardwareConcurrency <= 4 || matchMedia('(pointer: coarse)').matches

function SeaSound({ rain, active }: { rain: boolean; active: boolean }) {
  useFrame(() => tickSea(rain, active))
  useEffect(() => () => tickSea(false, false), [])
  return null
}

function Sun({ follow }: { follow: boolean }) {
  const light = useRef<DirectionalLight>(null)
  useFrame(() => {
    const sun = light.current
    if (!sun) return
    const x = follow ? position.x : 0
    const z = follow ? position.z : 0
    sun.position.set(x - 4.5, 8, z + 2.5)
    sun.target.position.set(x, 0, z)
    sun.target.updateMatrixWorld()
    const cam = sun.shadow.camera
    const span = follow ? 1.8 : Math.max(16, cityFit.span * 0.55)
    cam.left = -span
    cam.right = span
    cam.top = span
    cam.bottom = -span
    cam.near = 0.4
    cam.far = follow ? 16 : Math.max(40, cityFit.span)
    cam.updateProjectionMatrix()
  })
  return <directionalLight ref={light} name="sun" castShadow intensity={3} color="#ffdab9"
    shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.008} />
}

function Ready({onReady}:{onReady:()=>void}) {
  useEffect(onReady,[onReady])
  return null
}

function CityLoad({ slow }: { slow: boolean }) {
  return <div role="status" className="absolute inset-0 z-30 grid place-items-center bg-midnight">
    <div className="grid justify-items-center gap-4 px-6 text-center">
      <p className="font-mono text-xs tracking-[0.35em] text-electric">BLEU</p>
      <h1 className="text-[min(18vw,12vh)] leading-[.85] font-black tracking-[-.08em] italic">BLEU</h1>
      <p className="text-sm text-cloud/80">{slow ? 'The fort is taking longer than usual.' : 'The fort is coming into view.'}</p>
      {slow
        ? <button className="cursor-pointer rounded bg-active px-4 py-3 font-bold text-midnight" onClick={() => location.reload()}>Reload city</button>
        : <progress className="h-1 w-48 accent-electric" />}
    </div>
  </div>
}

export default function Preview() {
  const [phase, setPhase] = useState<Phase>('intro')
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const finish = useCallback(() => setPhase('orbit'), [])
  const orbit = phase === 'orbit'
  const [ready,setReady] = useState(false)
  const onReady = useCallback(()=>setReady(true),[])
  const busy = phase !== 'intro' && !ready
  const opening = phase === 'entering' || busy
  const [hidden,setHidden] = useState(false)
  const [night,setNight] = useState(false)
  const [rain,setRain] = useState(false)
  const [mapShown,setMapShown] = useState(false)
  const [slow,setSlow] = useState(false)
  const showMap = useCallback(() => setMapShown(true), [])
  const skipOpening = useCallback(() => setPhase('orbit'), [])
  useEffect(() => {
    useGLTF.preload(cityUrl)
    useGLTF.preload(drifterUrl)
    useGLTF.preload(horseUrl)
    useGLTF.preload(boatUrl)
    useGLTF.preload(character.url)
    Object.values(backdropUrls).forEach(url => useGLTF.preload(url))
  }, [])
  useEffect(() => {
    if (mapShown) return
    const id = window.setTimeout(() => setSlow(true), 20000)
    return () => window.clearTimeout(id)
  }, [mapShown])
  useLayoutEffect(()=>{
    function key(e:KeyboardEvent) {
      if (orbit && e.code==='KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
        setHidden(value=>!value)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[orbit])
  return <>
    <Canvas shadows={{ type: PCFSoftShadowMap }} frameloop={mapShown || orbit ? 'always' : 'demand'} dpr={[1, compact ? 1 : 1.25]}
      gl={{ antialias: !compact }} camera={{ near:.05, far: 2000, position: [12, 8.5, 11.5], fov: 48 }}>
      <color attach="background" args={[night?'#101932':'#ecb898']} />
      <fog attach="fog" args={[night?'#243451':'#efbba1', 8, 48]} />
      <Flyover phase={phase} reduced={reduced} finish={finish}/>
      <Atmosphere forcedNight={night} rain={rain && orbit} reduced={reduced} />
      <hemisphereLight name="sky" intensity={1.4} groundColor="#293854" />
      <Sun follow={orbit} />
      <Suspense fallback={null}>
        <CityMap onReady={showMap} reduced={reduced} />
        <Backdrop />
      </Suspense>
      {orbit && <Suspense fallback={null}>
        <Drifter/>
        <Horse/>
        <Boat/>
        <Player/>
        <SeaSound rain={rain} active />
        <Beacons/>
        <ShipWays/>
        <Navigation hidden={hidden}/><Ready onReady={onReady}/>
      </Suspense>}
    </Canvas>
    {!mapShown && <CityLoad slow={slow} />}
    {opening && mapShown && <Opening reduced={reduced} waiting={orbit && !ready} onSkip={skipOpening} />}
    <Entry busy={busy || phase === 'entering'} orbit={orbit} reduced={reduced}
      hidden={hidden} toggleHud={()=>setHidden(!hidden)} night={night} toggleNight={()=>setNight(!night)}
      rain={rain} toggleRain={()=>setRain(!rain)}
      toggleMotion={() => setReduced(!reduced)}
      change={() => {
        setReady(false)
        if (!orbit) {
          useGLTF.preload(character.url)
          useGLTF.preload(cityUrl)
          useGLTF.preload(drifterUrl)
          useGLTF.preload(horseUrl)
          useGLTF.preload(boatUrl)
        }
        setPhase(orbit ? 'intro' : 'entering')
      }} />
  </>
}
