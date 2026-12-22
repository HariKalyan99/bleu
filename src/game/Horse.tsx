import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Box3, Group, LoopRepeat, Quaternion, Vector3, type Mesh, type Object3D } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { inputs, stick } from './controls'
import { horseJump, horseLand, horseMount, horsePace, horsePresence } from './horseAudio'
import { position } from './locations'
import { getRide, poseOf, refreshNear, ride } from './ride'
import { canWalk, cityActive, cityFit, foothold, groundAt, impact } from './world/cityCollision'
import { metresPerUnit } from './world/district'

export const horseUrl = '/horse.glb'
export const saddle = { x: 4.55, y: 1.48, z: 10.18, yaw: 0.35 }
const nose = 0.16
const tail = 0.12
const point = new Vector3()
const seat = new Vector3()
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const idleBones = ['spine006_32', 'spine009_24', 'spine010_23', 'scull_22', 'earL_19', 'earR_17', 'spine_6', 'spine_end_5', 'front_thighL_29', 'front_thighR_14', 'front_shinL_28', 'front_shinR_13', 'thighL_36', 'thighR_3', 'shinL_35', 'shinR_2']
const legBones = ['front_thighL_29', 'front_thighR_14', 'front_shinL_28', 'front_shinR_13', 'thighL_36', 'thighR_3', 'shinL_35', 'shinR_2']

function poseBone(model: Object3D, rest: Map<string, Quaternion>, name: string, x: number, y: number, z: number) {
  const bone = model.getObjectByName(name)
  const base = rest.get(name)
  if (!bone || !base) return
  bone.quaternion.copy(base)
  bone.rotateX(x)
  bone.rotateY(y)
  bone.rotateZ(z)
}

function modelBounds(root: Object3D) {
  root.updateWorldMatrix(true, true)
  const bounds = new Box3()
  root.traverse(obj => {
    const mesh = obj as Mesh
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return
    const positions = mesh.geometry.attributes.position
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i)
      bounds.expandByPoint(point.applyMatrix4(mesh.matrixWorld))
    }
  })
  return bounds
}

export function Horse() {
  const { scene, animations } = useGLTF(horseUrl)
  const model = useMemo(() => clone(scene), [scene])
  const { actions } = useAnimations(animations, model)
  const body = useRef<Group>(null)
  const holder = useRef<Group>(null)
  const walking = useRef(false)
  const mounted = useRef(false)
  const altitude = useRef(0)
  const rise = useRef(0)
  const grounded = useRef(cityFit.deck)
  const rest = useRef(new Map<string, Quaternion>())
  const flickAt = useRef(0)

  useLayoutEffect(() => {
    const node = holder.current
    const horse = body.current
    if (!node || !horse) return
    const yaw = horse.rotation.y
    horse.rotation.y = 0
    node.scale.setScalar(1)
    node.position.y = 0
    horse.updateWorldMatrix(true, true)
    const bounds = modelBounds(node)
    const origin = node.getWorldPosition(new Vector3())
    const size = bounds.getSize(new Vector3())
    const scale = (1.86 / metresPerUnit) / Math.max(0.001, size.y)
    node.scale.setScalar(scale)
    node.position.y = -(bounds.min.y - origin.y) * scale
    horse.rotation.y = yaw
    model.traverse(obj => {
      obj.castShadow = true
      obj.frustumCulled = false
    })
    rest.current.clear()
    for (const name of idleBones) {
      const bone = model.getObjectByName(name)
      if (bone) rest.current.set(name, bone.quaternion.clone())
    }
    const walk = actions.Horse_walk
    if (walk) walk.setLoop(LoopRepeat, Infinity)
  }, [model, actions])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const time = state.clock.elapsedTime
    const horse = body.current
    if (!horse) return
    const driving = getRide().driving && getRide().mount === 'horse'
    if (driving !== mounted.current) {
      mounted.current = driving
      horseMount(driving)
      if (driving) {
        altitude.current = 0
        rise.current = 0
      }
    }
    const groundY = grounded.current
    if (driving) {
      const throttle = (inputs.has('KeyW') || inputs.has('ArrowUp') ? 1 : 0) - (inputs.has('KeyS') || inputs.has('ArrowDown') ? 1 : 0) || stick.y
      const steer = (inputs.has('KeyA') || inputs.has('ArrowLeft') ? 1 : 0) - (inputs.has('KeyD') || inputs.has('ArrowRight') ? 1 : 0) || -stick.x
      const limit = (throttle > 0 ? 12 : 3.5) / metresPerUnit
      const goal = throttle * limit
      const braking = throttle !== 0 && Math.sign(throttle) !== Math.sign(ride.speed || throttle)
      ride.speed += (goal - ride.speed) * (1 - Math.exp(-(braking ? 6 : 2.4) * dt))
      if (!throttle) ride.speed *= Math.exp(-3.2 * dt)
      if (Math.abs(ride.speed) < 0.002) ride.speed = 0
      const turning = Math.max(0.5, Math.min(1.45, Math.abs(ride.speed) * 1.5))
      ride.yaw += steer * turning * (ride.speed < -0.02 ? -1 : 1) * dt
      if (inputs.delete('Space') && altitude.current <= 0) {
        rise.current = 0.62
        horseJump()
      }
      rise.current -= 1.35 * dt
      const wasAir = altitude.current > 0
      altitude.current = Math.max(0, altitude.current + rise.current * dt)
      if (altitude.current === 0) rise.current = 0
      if (wasAir && altitude.current === 0) horseLand()
      const distance = ride.speed * dt
      const nx = ride.x - Math.sin(ride.yaw) * distance
      const nz = ride.z - Math.cos(ride.yaw) * distance
      const fx = nx - Math.sin(ride.yaw) * nose
      const fz = nz - Math.cos(ride.yaw) * nose
      const bx = nx + Math.sin(ride.yaw) * tail
      const bz = nz + Math.cos(ride.yaw) * tail
      const clear = !cityActive() || (
        canWalk(ride.x, ride.z, nx, nz, groundY, altitude.current) &&
        canWalk(ride.x, ride.z, fx, fz, groundY, altitude.current) &&
        canWalk(ride.x, ride.z, bx, bz, groundY, altitude.current)
      )
      if (clear) {
        ride.x = nx
        ride.z = nz
      } else if (distance) {
        ride.speed *= -0.2
        impact.amount = 1
      }
    } else {
      altitude.current = 0
      rise.current = 0
    }
    const pose = poseOf('horse')
    let ground = cityActive() ? groundAt(pose.x, pose.z, groundY) : cityFit.deck
    if (driving && altitude.current === 0) {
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
    } else if (driving) {
      pose.x = ride.x
      pose.z = ride.z
      pose.yaw = ride.yaw
    }
    if (altitude.current === 0) grounded.current = ground
    horse.position.set(pose.x, ground + altitude.current, pose.z)
    horse.rotation.y = pose.yaw + Math.PI
    const airborne = altitude.current > 0.012
    const moving = driving && Math.abs(ride.speed) > 0.01 && !airborne
    const walk = actions.Horse_walk
    if (walk && moving !== walking.current) {
      walking.current = moving
      if (moving) walk.reset().fadeIn(0.12).play()
      else walk.fadeOut(0.16)
    }
    if (walk && moving) walk.setEffectiveTimeScale(Math.min(1.85, 0.75 + Math.abs(ride.speed) * 1.15))
    const walkRunning = !!walk?.isRunning()
    if (!still && rest.current.size && !walkRunning && (!moving || airborne)) {
      const breath = Math.sin(time * 1.7)
      const sway = Math.sin(time * 1.15)
      const look = Math.sin(time * 0.55)
      if (time > flickAt.current) flickAt.current = time + 2.4 + Math.random() * 2.2
      const flick = time > flickAt.current - 0.18 ? Math.sin((flickAt.current - time) * 28) * 0.22 : 0
      poseBone(model, rest.current, 'spine006_32', breath * 0.11, 0, look * 0.08)
      poseBone(model, rest.current, 'spine009_24', breath * 0.07, look * 0.1, 0)
      poseBone(model, rest.current, 'spine010_23', 0.04 + breath * 0.06, look * 0.12, 0)
      poseBone(model, rest.current, 'scull_22', breath * 0.1, look * 0.14, 0)
      poseBone(model, rest.current, 'earL_19', flick, 0, 0.06 + flick * 0.5)
      poseBone(model, rest.current, 'earR_17', -flick * 0.7, 0, -0.06 - flick * 0.4)
      poseBone(model, rest.current, 'spine_6', 0, sway * 0.14, sway * 0.28)
      poseBone(model, rest.current, 'spine_end_5', 0, sway * 0.16, sway * 0.22)
      if (airborne) {
        const tuck = Math.min(1, altitude.current / 0.08)
        poseBone(model, rest.current, 'front_thighL_29', 0.15 * tuck, 0, 0.55 * tuck)
        poseBone(model, rest.current, 'front_thighR_14', 0.15 * tuck, 0, -0.55 * tuck)
        poseBone(model, rest.current, 'front_shinL_28', 0.7 * tuck, 0, 0)
        poseBone(model, rest.current, 'front_shinR_13', 0.7 * tuck, 0, 0)
        poseBone(model, rest.current, 'thighL_36', -0.35 * tuck, 0, 0.2 * tuck)
        poseBone(model, rest.current, 'thighR_3', -0.35 * tuck, 0, -0.2 * tuck)
        poseBone(model, rest.current, 'shinL_35', 0.55 * tuck, 0, 0)
        poseBone(model, rest.current, 'shinR_2', 0.55 * tuck, 0, 0)
      } else {
        for (const name of legBones) {
          const bone = model.getObjectByName(name)
          const base = rest.current.get(name)
          if (bone && base) bone.quaternion.copy(base)
        }
      }
    }
    const heard = driving || Math.hypot(pose.x - position.x, pose.z - position.z) < 2.6
    horsePresence(heard, driving)
    if (driving) horsePace(ride.speed, !airborne)
    horse.updateWorldMatrix(true, true)
    const backBone = model.getObjectByName('spine007_31') ?? model.getObjectByName('spine006_32')
    if (backBone) {
      backBone.getWorldPosition(seat)
      saddle.x = seat.x
      saddle.y = seat.y + 0.028
      saddle.z = seat.z
    } else {
      saddle.x = pose.x
      saddle.y = ground + altitude.current + 1.45 / metresPerUnit
      saddle.z = pose.z
    }
    saddle.yaw = pose.yaw
    refreshNear()
  })

  const start = poseOf('horse')
  return <group ref={body} position={[start.x, cityFit.deck, start.z]}>
    <group ref={holder}>
      <primitive object={model} />
    </group>
  </group>
}
