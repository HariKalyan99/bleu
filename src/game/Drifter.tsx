import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Box3, Group, Object3D, Vector3 } from 'three'
import { inputs, stick } from './controls'
import { engineDrive, engineRev } from './engine'
import { getRide, poseOf, refreshNear, ride, subscribeRide, toggleRide } from './ride'
import { canWalk, cityActive, cityFit, foothold, groundAt, impact } from './world/cityCollision'
import { metresPerUnit } from './world/district'

export const drifterUrl = '/drifter.glb'
const nose = 0.28

export function Drifter() {
  const { scene } = useGLTF(drifterUrl)
  const body = useRef<Group>(null)
  const wheels = useRef<Object3D[]>([])
  const baseSpin = useRef<number[]>([])
  const spun = useRef(0)
  const holder = useRef<Group>(null)
  const alt = useRef(0)
  const used = useRef(false)
  useLayoutEffect(() => {
    const node = holder.current
    const truck = body.current
    if (!node || !truck) return
    const yaw = truck.rotation.y
    truck.rotation.y = 0
    node.scale.setScalar(1)
    node.position.y = 0
    truck.updateWorldMatrix(true, true)
    const bounds = new Box3().setFromObject(node, true)
    const origin = node.getWorldPosition(new Vector3())
    const size = bounds.getSize(new Vector3())
    const scale = 0.46 / Math.max(0.001, size.x)
    node.scale.setScalar(scale)
    node.position.y = -(bounds.min.y - origin.y) * scale
    truck.rotation.y = yaw
    const found: Object3D[] = []
    scene.traverse(obj => {
      obj.castShadow = true
      obj.frustumCulled = false
      if (obj.name.startsWith('Smoke')) obj.visible = false
      if (/^(Front|Rear)_wheel(001)?$/.test(obj.name)) found.push(obj)
    })
    wheels.current = found
    baseSpin.current = found.map(wheel => wheel.rotation.z)
  }, [scene])

  useEffect(() => {
    const sync = () => engineDrive(getRide().driving && getRide().mount === 'car')
    sync()
    const unsubscribe = subscribeRide(sync)
    return () => {
      unsubscribe()
      engineDrive(false)
    }
  }, [])

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.code === 'Enter' && event.type === 'keydown' && !event.repeat) {
        event.preventDefault()
        toggleRide()
      }
      if (event.code !== 'AltLeft' && event.code !== 'AltRight') return
      event.preventDefault()
      if (event.type === 'keyup') {
        alt.current = 0
        used.current = false
      } else if (!alt.current) alt.current = performance.now()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }, [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const truck = body.current
    if (!truck) return
    if (alt.current && !used.current && performance.now() - alt.current >= 420) {
      used.current = true
      toggleRide()
    }
    const driving = getRide().driving && getRide().mount === 'car'
    const groundY = truck.position.y || cityFit.deck
    if (driving) {
      const throttle = (inputs.has('KeyW') || inputs.has('ArrowUp') ? 1 : 0) - (inputs.has('KeyS') || inputs.has('ArrowDown') ? 1 : 0) || stick.y
      const steer = (inputs.has('KeyA') || inputs.has('ArrowLeft') ? 1 : 0) - (inputs.has('KeyD') || inputs.has('ArrowRight') ? 1 : 0) || -stick.x
      const limit = (throttle > 0 ? 14 : 4) / metresPerUnit
      const goal = throttle * limit
      const braking = throttle !== 0 && Math.sign(throttle) !== Math.sign(ride.speed || throttle)
      ride.speed += (goal - ride.speed) * (1 - Math.exp(-(braking ? 6 : 2.2) * dt))
      if (!throttle) ride.speed *= Math.exp(-3 * dt)
      if (Math.abs(ride.speed) < 0.002) ride.speed = 0
      const turning = Math.max(0.45, Math.min(1.3, Math.abs(ride.speed) * 1.4))
      ride.yaw += steer * turning * (ride.speed < -0.02 ? -1 : 1) * dt
      const distance = ride.speed * dt
      const nx = ride.x - Math.sin(ride.yaw) * distance
      const nz = ride.z - Math.cos(ride.yaw) * distance
      const fx = nx - Math.sin(ride.yaw) * nose
      const fz = nz - Math.cos(ride.yaw) * nose
      const clear = !cityActive() || (canWalk(ride.x, ride.z, nx, nz, groundY) && canWalk(ride.x, ride.z, fx, fz, groundY))
      if (clear) {
        ride.x = nx
        ride.z = nz
      } else if (distance) {
        ride.speed *= -0.25
        impact.amount = 1
      }
      spun.current += distance / 0.055
      wheels.current.forEach((wheel, index) => { wheel.rotation.z = baseSpin.current[index] + spun.current })
      engineRev(ride.speed)
    }
    const pose = poseOf('car')
    let ground = cityActive() ? groundAt(pose.x, pose.z, groundY) : cityFit.deck
    if (driving) {
      const back = foothold(ride.x, ride.z, ground)
      if (back) {
        ride.x = back.x
        ride.z = back.z
        ride.speed = 0
        ground = cityActive() ? groundAt(ride.x, ride.z, cityFit.deck) : cityFit.deck
      }
      pose.x = ride.x
      pose.z = ride.z
      pose.yaw = ride.yaw
    }
    truck.position.set(pose.x, ground, pose.z)
    truck.rotation.y = pose.yaw + Math.PI / 2
    refreshNear()
  })

  return <group ref={body} position={[ride.x, cityFit.deck, ride.z]}>
    <group ref={holder}>
      <primitive object={scene} />
    </group>
  </group>
}
