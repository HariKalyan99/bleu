import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { position } from '../locations'
import { metresPerUnit, parkSpots } from './district'
import { trafficBoxes } from './trafficBoxes'

// Kenney Car Kit, CC0. https://kenney.nl/assets/car-kit
const models = ['/cars/sedan.glb', '/cars/suv.glb', '/cars/taxi.glb']
type Car = { axis: 'ns' | 'ew'; lane: number; dir: number; along: number; spin: number }
const cars: Car[] = Array.from({ length: 12 }, (_, index) => ({
  axis: index % 2 ? 'ew' : 'ns', dir: index % 4 < 2 ? 1 : -1,
  lane: index % 4 < 2 ? .32 : -.32, along: -10 + (index % 6) * 3.4, spin: 0,
}))
const boxFor = (car: Car): [number, number, number, number] => [
  car.axis === 'ew' ? car.along : car.lane,
  car.axis === 'ns' ? car.along : car.lane,
  car.axis === 'ew' ? .34 : .2,
  car.axis === 'ns' ? .34 : .2,
]
trafficBoxes.splice(0, trafficBoxes.length, ...cars.map(boxFor))
const flow = () => {
  const phase = (performance.now() / 1000) % 20
  return { ns: phase < 8 ? 1 : phase < 10 ? .4 : 0, ew: phase >= 10 && phase < 18 ? 1 : phase >= 18 ? .4 : 0 }
}
const corners = [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]
const scale = 1 / metresPerUnit
const brakeShape = new BoxGeometry(.22, .08, .04)

function prepare(source: Group) {
  const model = source.clone(true)
  const brakes: MeshBasicMaterial[] = []
  model.traverse(obj => {
    const mesh = obj as Mesh
    if (mesh.isMesh && !Array.isArray(mesh.material)) {
      mesh.castShadow = true
      mesh.material = (mesh.material as MeshStandardMaterial).clone()
    }
    if (obj.name.includes('wheel')) obj.userData.wheel = true
  })
  for (const side of [-.35, .35]) {
    const material = new MeshBasicMaterial({ color: '#3a1512', toneMapped: false })
    const lamp = new Mesh(brakeShape, material)
    lamp.position.set(side, .48, -1.15)
    model.add(lamp)
    brakes.push(material)
  }
  return { model, brakes }
}

export function Traffic({ reduced }: { reduced: boolean }) {
  const sedan = useGLTF(models[0]).scene
  const suv = useGLTF(models[1]).scene
  const taxi = useGLTF(models[2]).scene
  const parked = useMemo(() => parkSpots.map(spot => prepare([sedan, suv, taxi][spot.model])), [sedan, suv, taxi])
  const fleet = useMemo(() => cars.map((_, index) => prepare([sedan, suv, taxi][index % 3])), [sedan, suv, taxi])
  const bodies = useRef<(Group | null)[]>([])
  const bulbs = useMemo(() => corners.flatMap(() => [
    new MeshBasicMaterial({ color: '#3a1512', toneMapped: false }),
    new MeshBasicMaterial({ color: '#3a2a10', toneMapped: false }),
    new MeshBasicMaterial({ color: '#123018', toneMapped: false }),
  ]), [])
  useEffect(() => () => {
    bulbs.forEach(material => material.dispose())
    for (const item of [...fleet, ...parked]) item.brakes.forEach(material => material.dispose())
  }, [bulbs, fleet, parked])
  useFrame((_, delta) => {
    const lights = flow()
    const step = reduced ? 0 : Math.min(delta, .05) * 2.4
    cars.forEach((car, index) => {
      const before = car.along
      const open = car.axis === 'ns' ? lights.ns : lights.ew
      const ahead = car.axis === 'ns' ? position.z - car.along : position.x - car.along
      const beside = car.axis === 'ns' ? Math.abs(position.x - car.lane) : Math.abs(position.z - car.lane)
      const blocked = (beside < .35 && ahead * car.dir > 0 && ahead * car.dir < 1.1) || (open < 1 && car.along * car.dir > -.15 && car.along * car.dir < 1.05)
      if (!blocked) car.along += car.dir * step * (open === 0 ? .35 : 1)
      if (Math.abs(car.along) > 11.4) car.along = -Math.sign(car.along) * 11.2
      const traveled = car.along - before
      if (Math.abs(traveled) < 1) car.spin += traveled / .04
      trafficBoxes[index] = boxFor(car)
      const body = bodies.current[index]
      if (!body) return
      const [x, z] = trafficBoxes[index]
      body.position.set(x, .01, z)
      body.rotation.y = car.axis === 'ns' ? (car.dir > 0 ? 0 : Math.PI) : (car.dir > 0 ? -Math.PI / 2 : Math.PI / 2)
      body.traverse(obj => { if (obj.userData.wheel) obj.rotation.x = car.spin })
      for (const brake of fleet[index].brakes) brake.color.set(blocked ? '#ff4d3a' : '#3a1512')
    })
    corners.forEach((_, index) => {
      const open = index % 2 ? lights.ew : lights.ns
      bulbs[index * 3].color.set(open === 0 ? '#ff3b30' : '#3a1512')
      bulbs[index * 3 + 1].color.set(open === .4 ? '#ffb020' : '#3a2a10')
      bulbs[index * 3 + 2].color.set(open === 1 ? '#37d65b' : '#123018')
    })
  })
  return <>
    {parked.map(({ model }, index) => <group key={`park-${index}`} scale={scale}
      position={[parkSpots[index].x, .04, parkSpots[index].z]} rotation={[0, parkSpots[index].yaw, 0]}>
      <primitive object={model} />
    </group>)}
    {fleet.map(({ model }, index) => <group key={index} ref={node => { bodies.current[index] = node }} scale={scale}>
      <primitive object={model} />
    </group>)}
    {corners.map(([x, z], index) => <group key={`light-${index}`} position={[x, 0, z]}>
      <mesh position={[0, .55, 0]} castShadow>
        <cylinderGeometry args={[.025, .025, 1.1, 6]} />
        <meshStandardMaterial color="#273844" />
      </mesh>
      {[.95, 1.08, 1.21].map((y, bulb) => <mesh key={y} position={[0, y, 0]} material={bulbs[index * 3 + bulb]}>
        <boxGeometry args={[.09, .09, .09]} />
      </mesh>)}
    </group>)}
  </>
}

models.forEach(url => useGLTF.preload(url))
