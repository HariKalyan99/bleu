import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, Fog, InstancedMesh, Object3D, type DirectionalLight, type HemisphereLight } from 'three'
import { cityMood } from './mood'
import { cityFit, cityView } from './cityCollision'

const day = new Color('#ecb898')
const dusk = new Color('#101932')
const fogDay = new Color('#efbba1')
const fogNight = new Color('#243451')
const sunDay = new Color('#ffdab9')
const sunNight = new Color('#99cfff')
const skyDay = new Color('#ffffff')
const skyNight = new Color('#a2beff')

function paint(scene: { background: unknown; fog: unknown; getObjectByName: (name: string) => unknown }, amount: number) {
  const sun = scene.getObjectByName('sun') as DirectionalLight | undefined
  const sky = scene.getObjectByName('sky') as HemisphereLight | undefined
  if (!(scene.background instanceof Color) || !(scene.fog instanceof Fog) || !sun || !sky) return
  cityMood.dark = amount
  scene.background.copy(day).lerp(dusk, amount)
  scene.fog.color.copy(fogDay).lerp(fogNight, amount)
  scene.fog.near = cityView.wide ? 8 : 24
  scene.fog.far = cityView.wide ? Math.max(48, cityFit.span * 1.45) : Math.max(76, cityFit.span * 1.8)
  sun.intensity = 3 - amount * 2
  sun.color.copy(sunDay).lerp(sunNight, amount)
  sky.intensity = 1.4 - amount * .68
  sky.color.copy(skyDay).lerp(skyNight, amount)
}

export function Atmosphere({ forcedNight, rain, reduced }: { forcedNight: boolean; rain: boolean; reduced: boolean }) {
  const { scene } = useThree()
  useLayoutEffect(() => { if (forcedNight) paint(scene, 1) }, [forcedNight, scene])
  useFrame(({ clock }) => {
    paint(scene, forcedNight || reduced ? (forcedNight ? 1 : 0) : Math.sin(clock.elapsedTime / 16) * .5 + .5)
  })
  return rain && !reduced ? <Rain /> : null
}

function Rain() {
  const mesh = useRef<InstancedMesh>(null)
  const drops = useMemo(() => Array.from({ length: 80 }, (_, index) => ({
    x: (index % 10) * .8 - 3.6, y: (index % 8) * .5, z: Math.floor(index / 10) * .8 - 3.2,
  })), [])
  const block = useMemo(() => new Object3D(), [])
  useFrame(({ camera }, delta) => {
    const city = mesh.current!
    drops.forEach((drop, index) => {
      drop.y -= delta * 7
      if (drop.y < 0) drop.y = 4
      block.position.set(camera.position.x + drop.x, drop.y, camera.position.z + drop.z)
      block.scale.set(.012, .18, .012)
      block.updateMatrix()
      city.setMatrixAt(index, block.matrix)
    })
    city.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[undefined, undefined, drops.length]}>
    <boxGeometry />
    <meshBasicMaterial color="#d5e7ef" transparent opacity={.45} />
  </instancedMesh>
}
