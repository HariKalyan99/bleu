import { useFrame } from '@react-three/fiber'
import { useRef, useSyncExternalStore } from 'react'
import { type Mesh } from 'three'
import { position } from './locations'
import { beacons, getProgress, markFound, subscribe } from './missions'
import { cityActive, cityFit, groundAt } from './world/cityCollision'

const still = matchMedia('(prefers-reduced-motion: reduce)').matches

function Beacon({ x, z, id }: { x: number; z: number; id: string }) {
  const mesh = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    const marker = mesh.current
    if (!marker) return
    const deck = cityActive() ? groundAt(x, z, cityFit.deck) : cityFit.deck
    marker.position.y = deck + (still ? 0.08 : 0.08 + Math.sin(clock.elapsedTime * 3 + x) * 0.03)
    marker.rotation.y += still ? 0 : .02
    if (Math.hypot(x - position.x, z - position.z) < 0.5) markFound(id)
  })
  return <mesh ref={mesh} position={[x, cityFit.deck + 0.08, z]} castShadow>
    <octahedronGeometry args={[.05, 0]} />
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
