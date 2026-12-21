import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { Vector3, type Camera } from 'three'
import { eye, pitch, reach, spawnZ } from './camera'
import { locations } from './locations'
import { cityFit } from './world/cityCollision'

export type Phase = 'intro' | 'entering' | 'orbit'

export const OPENING_SECONDS = 8.2

const look = new Vector3()

type Shot = { pos: [number, number, number]; look: [number, number, number] }

export function landingPose() {
  const deck = cityFit.deck
  return {
    x: 0,
    y: deck + eye + reach * Math.sin(pitch),
    z: spawnZ + reach * Math.cos(pitch),
    lookX: 0,
    lookY: deck + eye,
    lookZ: spawnZ,
  }
}

export function landCamera(camera: Camera) {
  const pose = landingPose()
  camera.position.set(pose.x, pose.y, pose.z)
  camera.lookAt(pose.lookX, pose.lookY, pose.lookZ)
}

function openingShots(start: Vector3): Shot[] {
  const deck = cityFit.deck
  const span = cityFit.span
  const high = deck + Math.max(10, span * 0.46)
  const mid = deck + Math.max(7.2, span * 0.32)
  const green = locations[0]
  const harbor = locations[1]
  const blimp = locations[2]
  const wheel = locations[3]
  const pose = landingPose()
  return [
    { pos: [start.x, start.y, start.z], look: [0, deck + 1.4, 0] },
    { pos: [span * 0.42, high, span * 0.62], look: [0, deck + 1.8, 0] },
    { pos: [5.2, mid + 1.6, 3.4], look: [blimp.x, deck + 3.2, blimp.z] },
    { pos: [-2.4, mid + 0.6, 11.2], look: [harbor.x, deck + 0.5, harbor.z] },
    { pos: [9.4, mid + 0.4, 6.8], look: [wheel.x, deck + 2.1, wheel.z] },
    { pos: [green.x + 5, deck + 5.4, green.z + 7], look: [green.x, deck + 0.5, green.z] },
    { pos: [1.1, deck + 3.1, spawnZ + 5.4], look: [0, deck + 0.4, spawnZ] },
    { pos: [pose.x, pose.y, pose.z], look: [pose.lookX, pose.lookY, pose.lookZ] },
  ]
}

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

function sampleOpening(camera: Camera, shots: Shot[], t: number) {
  const scaled = Math.min(1, Math.max(0, t)) * (shots.length - 1)
  const index = Math.min(shots.length - 2, Math.floor(scaled))
  const u = smooth(scaled - index)
  const from = shots[index]
  const to = shots[index + 1]
  camera.position.set(
    from.pos[0] + (to.pos[0] - from.pos[0]) * u,
    from.pos[1] + (to.pos[1] - from.pos[1]) * u,
    from.pos[2] + (to.pos[2] - from.pos[2]) * u,
  )
  look.set(
    from.look[0] + (to.look[0] - from.look[0]) * u,
    from.look[1] + (to.look[1] - from.look[1]) * u,
    from.look[2] + (to.look[2] - from.look[2]) * u,
  )
  camera.lookAt(look)
}

export function Flyover({ phase, reduced, finish }: {
  phase: Phase; reduced: boolean; finish: () => void
}) {
  const { camera, invalidate } = useThree()
  const fromOpening = useRef(false)
  useLayoutEffect(() => {
    if (phase === 'orbit') {
      if (fromOpening.current) {
        landCamera(camera)
        fromOpening.current = false
        invalidate()
      }
      return
    }
    const entering = phase === 'entering'
    if (entering) fromOpening.current = true
    const start = camera.position.clone()
    const progress = { value: 0 }
    const shots = entering ? openingShots(start) : null
    const update = () => {
      const t = progress.value
      if (entering && shots) sampleOpening(camera, shots, t)
      else {
        const k = cityFit.span / 96
        camera.position.set((22 + 26 * (1 - t)) * k, (16 + 18 * (1 - t)) * k, (34 + 12 * (1 - t)) * k)
        camera.lookAt(0, cityFit.deck + 0.45, 0)
      }
      invalidate()
    }
    update()
    const tween = gsap.to(progress, {
      value: 1,
      duration: reduced ? 0 : entering ? OPENING_SECONDS : 12,
      ease: entering ? 'none' : 'power2.out',
      onUpdate: update,
      onComplete: entering ? () => { landCamera(camera); finish() } : undefined,
    })
    return () => { tween.kill() }
  }, [camera, invalidate, phase, reduced, finish])
  return null
}
