import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import { Box3, Group, Vector3 } from 'three'
import { inputs, stick } from './controls'
import { getRide, poseOf, refreshNear, ride } from './ride'
import { clearWater, inSea, sea, waterHeight } from './world/cityCollision'
import { metresPerUnit } from './world/district'

export const boatUrl = '/boat.glb'
export const boatSeat = { x: -9.42, y: 0.98, z: 7.5, yaw: 0 }
const nose = 0.46
const beam = 0.17
const seatPoint = new Vector3()

function surface(x: number, z: number) {
  return waterHeight(x, z) ?? sea.y
}

function boatOpen(x: number, z: number, yaw: number) {
  const points: [number, number][] = []
  for (const along of [-nose, -nose * 0.5, 0, nose * 0.5, nose]) {
    for (const side of [-beam, 0, beam]) {
      points.push([
        x - Math.sin(yaw) * along + Math.cos(yaw) * side,
        z - Math.cos(yaw) * along - Math.sin(yaw) * side,
      ])
    }
  }
  return points.every(([px, pz]) => inSea(px, pz) && clearWater(px, pz) && waterHeight(px, pz) != null)
}

export function Boat() {
  const { scene } = useGLTF(boatUrl)
  const body = useRef<Group>(null)
  const holder = useRef<Group>(null)

  useLayoutEffect(() => {
    const node = holder.current
    const boat = body.current
    if (!node || !boat) return
    const yaw = boat.rotation.y
    boat.rotation.y = 0
    node.scale.setScalar(1)
    node.position.set(0, 0, 0)
    boat.updateWorldMatrix(true, true)
    const bounds = new Box3().setFromObject(node, true)
    const origin = node.getWorldPosition(new Vector3())
    const size = bounds.getSize(new Vector3())
    const scale = 0.92 / Math.max(0.001, size.z)
    node.scale.setScalar(scale)
    const hull = node.getObjectByName('boat_0') ?? node
    const hullBounds = new Box3().setFromObject(hull, true)
    node.position.y = -(hullBounds.min.y - origin.y) * scale - 0.045
    boat.rotation.y = yaw
    scene.traverse(obj => {
      obj.castShadow = true
      obj.frustumCulled = false
    })
  }, [scene])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const boat = body.current
    if (!boat) return
    const driving = getRide().driving && getRide().mount === 'boat'
    if (driving) {
      const throttle = (inputs.has('KeyW') || inputs.has('ArrowUp') ? 1 : 0) - (inputs.has('KeyS') || inputs.has('ArrowDown') ? 1 : 0) || stick.y
      const steer = (inputs.has('KeyA') || inputs.has('ArrowLeft') ? 1 : 0) - (inputs.has('KeyD') || inputs.has('ArrowRight') ? 1 : 0) || -stick.x
      const limit = (throttle > 0 ? 11 : 4) / metresPerUnit
      const goal = throttle * limit
      ride.speed += (goal - ride.speed) * (1 - Math.exp(-2.1 * dt))
      if (!throttle) ride.speed *= Math.exp(-1.8 * dt)
      if (Math.abs(ride.speed) < 0.002) ride.speed = 0
      ride.yaw += steer * 1.15 * (ride.speed < -0.02 ? -1 : 1) * dt
      const distance = ride.speed * dt
      const nx = ride.x - Math.sin(ride.yaw) * distance
      const nz = ride.z - Math.cos(ride.yaw) * distance
      const open = boatOpen(nx, nz, ride.yaw)
      if (open) {
        ride.x = nx
        ride.z = nz
      } else if (distance) ride.speed = 0
    }
    const pose = poseOf('boat')
    if (driving) {
      pose.x = ride.x
      pose.z = ride.z
      pose.yaw = ride.yaw
    }
    const height = surface(pose.x, pose.z)
    boat.position.set(pose.x, height, pose.z)
    boat.rotation.y = pose.yaw + Math.PI
    boat.updateWorldMatrix(true, true)
    const seat = scene.getObjectByName('seat_2') ?? scene.getObjectByName('cushion_3')
    if (seat) {
      seat.getWorldPosition(seatPoint)
      boatSeat.x = seatPoint.x
      boatSeat.y = seatPoint.y + 0.16
      boatSeat.z = seatPoint.z
    } else {
      boatSeat.x = pose.x
      boatSeat.y = height + 0.16
      boatSeat.z = pose.z
    }
    boatSeat.yaw = pose.yaw
    refreshNear()
  })

  const start = poseOf('boat')
  return <group ref={body} position={[start.x, sea.y, start.z]} rotation={[0, start.yaw + Math.PI, 0]}>
    <group ref={holder}>
      <primitive object={scene} />
    </group>
  </group>
}
