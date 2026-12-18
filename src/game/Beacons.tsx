import { useFrame } from '@react-three/fiber'
import { useRef, useSyncExternalStore } from 'react'
import { type Mesh } from 'three'
import { position } from './locations'
import { beacons, getProgress, markFound, subscribe } from './missions'

const still = matchMedia('(prefers-reduced-motion: reduce)').matches

function Beacon({ x, z, id }: { x: number; z: number; id: string }) {
  const mesh = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    const marker = mesh.current
    if (!marker) return
    marker.position.y = still ? .16 : .16 + Math.sin(clock.elapsedTime * 3 + x) * .03
    marker.rotation.y += still ? 0 : .02
    if (Math.hypot(x - position.x, z - position.z) < .4) markFound(id)
  })
  return <mesh ref={mesh} position={[x, .16, z]} castShadow>
    <octahedronGeometry args={[.07, 0]} />
    <meshStandardMaterial color="#b6ff4a" emissive="#b6ff4a" emissiveIntensity={.35} />
  </mesh>
}

export function Beacons() {
  const progress = useSyncExternalStore(subscribe, getProgress)
  return <>
    {beacons.filter(beacon => !progress.found.includes(beacon.id)).map(beacon =>
      <Beacon key={beacon.id} {...beacon} />)}
  </>
}
