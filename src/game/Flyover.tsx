import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import gsap from 'gsap'
import { eye, pitch, reach, spawnZ } from './camera'

export type Phase = 'intro' | 'entering' | 'orbit'

export function Flyover({ phase, reduced, finish }: {
  phase: Phase; reduced: boolean; finish: () => void
}) {
  const { camera, invalidate } = useThree()
  useLayoutEffect(() => {
    if (phase === 'orbit') return
    const entering = phase === 'entering'
    const start = camera.position.clone()
    const progress = { value: 0 }
    const update = () => {
      const t = progress.value
      if (entering) {
        camera.position.set(
          start.x*(1-t)**4,
          start.y*(1-t)+(eye+reach*Math.sin(pitch))*t,
          start.z*(1-t)+(spawnZ+reach*Math.cos(pitch))*t
        )
      } else {
        camera.position.set(4+14*(1-t),7+12*(1-t),18+6*(1-t))
      }
      camera.lookAt(0, entering ? 2+(eye-2)*t : 2, entering ? spawnZ*t : 0)
      invalidate()
    }
    update()
    const tween = gsap.to(progress, {
      value: 1,
      duration: reduced ? 0 : entering ? 1.45 : 12,
      ease: entering ? 'power2.inOut' : 'power2.out',
      onUpdate: update, onComplete: entering ? finish : undefined,
    })
    return () => { tween.kill() }
  }, [camera, invalidate, phase, reduced, finish])
  return null
}
