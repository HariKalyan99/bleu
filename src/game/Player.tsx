import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Box3, type AnimationAction, type Group } from 'three'
import { FollowCamera, spawnZ, reach as defaultReach, pitch as defaultPitch } from './camera'
import { obstacles, metresPerUnit } from './world/district'
import { trafficBoxes } from './world/trafficBoxes'

import { character, inputs, stick } from './controls'
import { position } from './locations'
const keys = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space)$/
function free(x:number,z:number) {
  return Math.max(Math.abs(x),Math.abs(z)) < 11.85 &&
    !obstacles.some(([cx,,cz,w,,d]) => Math.abs(cx-x)<w/2+.055 && Math.abs(cz-z)<d/2+.055) &&
    !trafficBoxes.some(([cx,cz,w,d]) => Math.abs(cx-x)<w/2+.055 && Math.abs(cz-z)<d/2+.055)
}

export function Player() {
  const { scene, animations } = useGLTF(character.url)
  const { actions } = useAnimations(animations, scene)
  const body = useRef<Group>(null)
  const current = useRef<AnimationAction | null>(null)
  const velocity = useRef(0)
  const altitude = useRef(0)
  const reach = useRef(defaultReach)
  const {camera,gl} = useThree()
  useEffect(() => {
    const player = body.current!
    player.scale.setScalar(1)
    player.updateWorldMatrix(true,true)
    const bounds = new Box3().setFromObject(scene)
    player.scale.setScalar(character.height / metresPerUnit / (bounds.max.y-bounds.min.y))
    scene.traverse(obj => { obj.castShadow = true })
    let yaw = 0, pitch = defaultPitch, distance = defaultReach
    const touches = new Map<number,PointerEvent>()
    const span = () => {
      const [a,b] = touches.values()
      return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
    }
    let pointer = -1, x = 0, y = 0
    const canvas = gl.domElement
    canvas.classList.add('touch-none')
    const down = (e:PointerEvent) => {
      if (touches.size >= 2) return
      touches.set(e.pointerId,e)
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      x = e.clientX
      y = e.clientY
    }
    const move = (e:PointerEvent) => {
      if (!touches.has(e.pointerId)) return
      if (touches.size===2) {
        const before = span()
        touches.set(e.pointerId,e)
        distance = Math.min(1.5,Math.max(.45,distance+(before-span())*.004))
        reach.current = distance
        return
      }
      touches.set(e.pointerId,e)
      if (pointer !== e.pointerId) return
      yaw -= (e.clientX-x)*.0085
      pitch = Math.min(1.1,Math.max(.05,pitch+(e.clientY-y)*.0065))
      x = e.clientX
      y = e.clientY
      camera.rotation.set(-pitch,yaw,0,'YXZ')
    }
    camera.rotation.set(-pitch,yaw,0,'YXZ')
    const up = (e:PointerEvent) => {
      touches.delete(e.pointerId)
      const remaining = touches.values().next().value
      pointer = remaining?.pointerId ?? -1
      x = remaining?.clientX ?? 0
      y = remaining?.clientY ?? 0
    }
    const zoom = (e:WheelEvent) => {
      distance = Math.min(1.5,Math.max(.45,distance+e.deltaY*.001))
      reach.current = distance
    }
    reach.current = distance
    const key = (e:KeyboardEvent) => {
      if (!keys.test(e.code) || (e.target instanceof HTMLInputElement)) return
      e.preventDefault()
      if (e.type==='keyup') inputs.delete(e.code)
      else if (!e.repeat) inputs.add(e.code)
    }
    const clear = () => inputs.clear()
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',key)
    window.addEventListener('blur',clear)
    canvas.addEventListener('pointerdown',down)
    canvas.addEventListener('pointermove',move)
    canvas.addEventListener('lostpointercapture',up)
    canvas.addEventListener('wheel',zoom)
    return () => {
      clear()
      canvas.classList.remove('touch-none')
      current.current = null
      window.removeEventListener('keydown',key)
      window.removeEventListener('keyup',key)
      window.removeEventListener('blur',clear)
      canvas.removeEventListener('pointerdown',down)
      canvas.removeEventListener('pointermove',move)
      canvas.removeEventListener('lostpointercapture',up)
      canvas.removeEventListener('wheel',zoom)
    }
  },[camera,gl,scene])

  const follow = useRef(new FollowCamera())
  useFrame((_,delta) => {
    const dt = Math.min(delta,.05)
    const player = body.current!
    const p = player.position
    const held = (a:string,b:string) => Number(inputs.has(a)||inputs.has(b))
    let right = held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')
    let forward = held('KeyW','ArrowUp')-held('KeyS','ArrowDown')
    if (!right && !forward) { right = stick.x; forward = stick.y }
    const run = held('ShiftLeft','ShiftRight')
    const effort = Math.min(1, Math.hypot(right, forward))
    const angle = camera.rotation.y + Math.atan2(-right,forward)
    const step = (run ? 5 : 1.8)*effort*dt/metresPerUnit
    const x = p.x-Math.sin(angle)*step, z = p.z-Math.cos(angle)*step
    const oldX = p.x, oldZ = p.z
    if (right || forward) {
      if (free(x,p.z)) p.x = x
      if (free(p.x,z)) p.z = z
      const turn = angle+Math.PI-player.rotation.y
      player.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-16*dt))
    }
    if (inputs.delete('Space') && !altitude.current) velocity.current = .51
    velocity.current -= 1.23*dt
    altitude.current = Math.max(0,altitude.current+velocity.current*dt)
    const sidewalk = [p.x,p.z].every(v=>Math.abs(v)>1.1 && Math.abs(v)<10)
    const ground = sidewalk ? (p.x>1.7 && p.z>1.7 && p.x<9.4 && p.z<9.4 ? .066 : .04) : 0
    p.y = ground+altitude.current
    const action = actions[p.x===oldX && p.z===oldZ ? 'idle' : run ? 'run' : 'walk']
    if (action && action!==current.current) {
      current.current?.fadeOut(.18)
      action.reset().fadeIn(.18).play()
      current.current = action
    }
    current.current?.setEffectiveTimeScale(action === actions.idle ? 1 : (run ? 1.15 : .7+.5*effort))
    player.visible = follow.current.update(camera,p,reach.current,dt)
    position.x = p.x
    position.z = p.z
    position.yaw = camera.rotation.y
  })
  return <group ref={body} position={[0,0,spawnZ]} rotation={[0,Math.PI,0]}>
    <primitive object={scene}/>
  </group>
}
