import { Canvas } from '@react-three/fiber'
import { Player } from './Player'
import { Navigation } from './Navigation'
import { character } from './controls'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Object3D, InstancedMesh, Color } from 'three'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Flyover, type Phase } from './Flyover'
import { Entry } from '../app/Entry'
import { solids, crowns, lights } from './world/district'
import { Road, Pedestrians } from './world/StreetLife'
import { Traffic } from './world/Traffic'
import { Beacons } from './Beacons'
import { Atmosphere } from './world/Atmosphere'
import { cityMood } from './world/mood'

const compact = navigator.hardwareConcurrency <= 4 || matchMedia('(pointer: coarse)').matches

function Batch({ foliage = false, lit = false }) {
  const parts = lit ? lights : foliage ? crowns : solids
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const block = new Object3D()
    const city = mesh.current!
    parts.forEach(([x,y,z,w,h,d,color], index) => {
      block.position.set(x, y + h / 2, z)
      block.scale.set(w,h,d)
      block.updateMatrix()
      city.setMatrixAt(index, block.matrix)
      city.setColorAt(index, new Color(color))
    })
    city.computeBoundingSphere()
    city.instanceMatrix.needsUpdate = true
    if (city.instanceColor) city.instanceColor.needsUpdate = true
  }, [parts])
  useFrame(() => {
    if (!lit || !mesh.current) return
    const show = cityMood.dark > .62
    if (mesh.current.visible !== show) mesh.current.visible = show
  })
  return <instancedMesh castShadow={!lit} receiveShadow={!lit} ref={mesh} args={[undefined, undefined, parts.length]}>
    {foliage ? <icosahedronGeometry args={[.5,1]}/> : <boxGeometry />}
    {lit ? <meshBasicMaterial toneMapped={false}/> : <meshStandardMaterial flatShading />}
  </instancedMesh>
}

function Ready({onReady}:{onReady:()=>void}) {
  useEffect(onReady,[onReady])
  return null
}

function Loading() {
  const [slow,setSlow] = useState(false)
  useEffect(()=>{
    const id = setTimeout(()=>setSlow(true),10000)
    return ()=>clearTimeout(id)
  },[])
  return <div role="status" className="absolute bottom-12 z-30 rounded-lg bg-midnight/90 px-5 py-3 text-sm">
    {slow ? <>Still loading. <button className="cursor-pointer text-electric" onClick={()=>location.reload()}>Reload district</button></> : 'Entering Downtown…'}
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
  const [hidden,setHidden] = useState(false)
  const [night,setNight] = useState(false)
  const [rain,setRain] = useState(false)
  useLayoutEffect(()=>{
    function key(e:KeyboardEvent) {
      if (orbit && e.code==='KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
        setHidden(value=>!value)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[orbit])
  return <>
    <Canvas shadows={!compact} frameloop={orbit ? 'always' : 'demand'} dpr={[1, compact ? 1 : 1.5]}
      gl={{ antialias: !compact }} camera={{ near:.01, position: [18, 19, 24], fov: 48 }}>
      <color attach="background" args={[night?'#101932':'#ecb898']} />
      <fog attach="fog" args={[night?'#243451':'#efbba1', 24, 76]} />
      <Flyover phase={phase} reduced={reduced} finish={finish}/>
      <Atmosphere forcedNight={night} rain={rain && orbit} reduced={reduced} />
      <hemisphereLight name="sky" intensity={1.4} groundColor="#293854" />
      <directionalLight name="sun" castShadow={!compact} position={[-18, 24, 12]} color="#ffdab9" intensity={3}
        shadow-mapSize={[2048,2048]} shadow-normalBias={.012}
        shadow-camera-left={-18} shadow-camera-right={18}
        shadow-camera-top={18} shadow-camera-bottom={-18} />
      <Road/>
      <Batch />
      <Batch foliage />
      <Batch lit />
      <Traffic reduced={reduced || !orbit} />
      {orbit && <Suspense fallback={null}>
        <Player/><Pedestrians compact={compact}/><Beacons/><Navigation hidden={hidden}/><Ready onReady={onReady}/>
      </Suspense>}
    </Canvas>
    {busy && <Loading/>}
    <Entry busy={busy} orbit={orbit} reduced={reduced}
      hidden={hidden} toggleHud={()=>setHidden(!hidden)} night={night} toggleNight={()=>setNight(!night)}
      rain={rain} toggleRain={()=>setRain(!rain)}
      toggleMotion={() => setReduced(!reduced)}
      change={() => {
        setReady(false)
        if (!orbit) useGLTF.preload(character.url)
        setPhase(orbit ? 'intro' : 'entering')
      }} />
  </>
}
