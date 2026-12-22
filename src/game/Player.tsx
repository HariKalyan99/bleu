import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Box3, Vector3, type AnimationAction, type Group, type Object3D } from 'three'
import { FollowCamera, spawnZ, reach as defaultReach, pitch as defaultPitch } from './camera'
import { obstacles, metresPerUnit } from './world/district'
import { trafficBoxes } from './world/trafficBoxes'
import { canWalk, cityActive, cityFit, foothold, groundAt, groundSurface, impact } from './world/cityCollision'
import { characterSteps, hushSteps } from './footstepAudio'

import { character, inputs, look, stick } from './controls'
import { position } from './locations'
import { saddle } from './Horse'
import { getRide, ride } from './ride'
const seat = new Vector3()
function ridePose(root: Object3D) {
  const bend = (name: string, x: number, y: number, z: number) => {
    const bone = root.getObjectByName(name)
    if (!bone) return
    bone.rotation.x += x
    bone.rotation.y += y
    bone.rotation.z += z
  }
  bend('mixamorigSpine', -0.08, 0, 0)
  bend('mixamorigLeftUpLeg', -1.0, 0, -1.35)
  bend('mixamorigRightUpLeg', -1.15, 0, -0.25)
  bend('mixamorigLeftLeg', 0.7, 0, 0)
  bend('mixamorigRightLeg', 0.85, 0, 0)
  bend('mixamorigLeftFoot', -0.3, 0, 0.12)
  bend('mixamorigRightFoot', -0.3, 0, -0.12)
  bend('mixamorigLeftArm', 0.05, -0.55, -0.2)
  bend('mixamorigRightArm', 0.2, 0.7, -0.15)
  bend('mixamorigLeftForeArm', -0.45, 0.15, 0)
  bend('mixamorigRightForeArm', 0.4, -0.1, 0)
}
const keys = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space)$/
function take(actions: Record<string, AnimationAction | null>, ...names: string[]) {
  for (const name of names) {
    const key = Object.keys(actions).find(item => item.toLowerCase() === name)
    if (key && actions[key]) return actions[key]
  }
}
function free(x:number,z:number,fromX:number,fromZ:number,y:number) {
  if (cityActive()) return Math.abs(x) < 280 && Math.abs(z) < 200 && canWalk(fromX,fromZ,x,z,y)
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
    player.updateWorldMatrix(true, true)
    const bounds = new Box3().setFromObject(scene)
    player.scale.setScalar(character.height / metresPerUnit / (bounds.max.y - bounds.min.y))
    scene.traverse(obj => { obj.castShadow = true; obj.frustumCulled = false })
    camera.rotation.reorder('YXZ')
    let yaw = camera.rotation.y, pitch = Math.min(1.15, Math.max(-.25, -camera.rotation.x || defaultPitch)), distance = defaultReach
    const touches = new Map<number,PointerEvent>()
    const span = () => {
      const [a,b] = touches.values()
      return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
    }
    let pointer = -1, x = 0, y = 0
    const canvas = gl.domElement
    const desktopLook = matchMedia('(pointer: fine) and (hover: hover)').matches
    canvas.classList.add('touch-none')
    const aim = (dx: number, dy: number, mouse: boolean) => {
      camera.rotation.reorder('YXZ')
      yaw = camera.rotation.y
      pitch = -camera.rotation.x
      yaw -= dx * (mouse ? .0024 : .0085)
      pitch = Math.min(1.15, Math.max(-.25, pitch + dy * (mouse ? .002 : .0065)))
      camera.rotation.set(-pitch, yaw, 0, 'YXZ')
    }
    const releaseLook = () => {
      look.active = false
      canvas.style.cursor = ''
      if (document.pointerLockElement === canvas) document.exitPointerLock()
    }
    const engageLook = () => {
      if (!desktopLook) return
      look.active = true
      canvas.style.cursor = 'none'
      const locked = canvas.requestPointerLock()
      if (locked && typeof locked.catch === 'function') locked.catch(() => {})
    }
    const down = (e:PointerEvent) => {
      if (e.pointerType === 'mouse') return
      if (touches.size >= 2) return
      touches.set(e.pointerId,e)
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      x = e.clientX
      y = e.clientY
    }
    const move = (e:PointerEvent) => {
      if (e.pointerType === 'mouse' || !touches.has(e.pointerId)) return
      if (touches.size===2) {
        const before = span()
        touches.set(e.pointerId,e)
        distance = Math.min(1.5,Math.max(.45,distance+(before-span())*.004))
        reach.current = distance
        return
      }
      touches.set(e.pointerId,e)
      if (pointer !== e.pointerId) return
      aim(e.clientX-x, e.clientY-y, false)
      x = e.clientX
      y = e.clientY
    }
    camera.rotation.set(-pitch,yaw,0,'YXZ')
    const up = (e:PointerEvent) => {
      if (e.pointerType === 'mouse') return
      touches.delete(e.pointerId)
      const remaining = touches.values().next().value
      pointer = remaining?.pointerId ?? -1
      x = remaining?.clientX ?? 0
      y = remaining?.clientY ?? 0
    }
    const twice = (e: MouseEvent) => {
      e.preventDefault()
      if (look.active) releaseLook()
      else engageLook()
    }
    const mouse = (e: MouseEvent) => {
      if (!look.active) return
      aim(e.movementX, e.movementY, true)
    }
    let locked = false
    const lockChange = () => {
      if (document.pointerLockElement === canvas) {
        locked = true
        look.active = true
        canvas.style.cursor = 'none'
        return
      }
      if (!locked) return
      locked = false
      releaseLook()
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
    const clear = () => {
      inputs.clear()
      releaseLook()
    }
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',key)
    window.addEventListener('blur',clear)
    if (desktopLook) {
      window.addEventListener('mousemove',mouse)
      document.addEventListener('pointerlockchange',lockChange)
      canvas.addEventListener('dblclick',twice)
    }
    canvas.addEventListener('pointerdown',down)
    canvas.addEventListener('pointermove',move)
    canvas.addEventListener('pointerup',up)
    canvas.addEventListener('lostpointercapture',up)
    canvas.addEventListener('wheel',zoom)
    return () => {
      clear()
      canvas.classList.remove('touch-none')
      current.current = null
      window.removeEventListener('keydown',key)
      window.removeEventListener('keyup',key)
      window.removeEventListener('blur',clear)
      if (desktopLook) {
        window.removeEventListener('mousemove',mouse)
        document.removeEventListener('pointerlockchange',lockChange)
        canvas.removeEventListener('dblclick',twice)
      }
      canvas.removeEventListener('pointerdown',down)
      canvas.removeEventListener('pointermove',move)
      canvas.removeEventListener('pointerup',up)
      canvas.removeEventListener('lostpointercapture',up)
      canvas.removeEventListener('wheel',zoom)
    }
  },[camera,gl,scene])

  const follow = useRef(new FollowCamera())
  const blocked = useRef(false)
  const aboard = useRef(false)
  useFrame((_,delta) => {
    const dt = Math.min(delta,.05)
    const player = body.current!
    const p = player.position
    if (ride.dismount) {
      p.x = ride.dismount.x
      p.z = ride.dismount.z
      ride.dismount = null
      altitude.current = 0
      velocity.current = 0
    }
    if (getRide().driving) {
      hushSteps()
      if (!aboard.current) camera.rotation.y = ride.yaw
      aboard.current = true
      const horse = getRide().mount === 'horse'
      if (!look.active) {
        const chase = ride.yaw - camera.rotation.y
        camera.rotation.y += Math.atan2(Math.sin(chase), Math.cos(chase)) * (1 - Math.exp(-2.4 * dt))
      }
      if (horse) {
        scene.visible = true
        const idle = take(actions, 'idle', 'breath')
        if (idle && !idle.isRunning()) {
          idle.reset().play()
          current.current = idle
        }
        ridePose(scene)
        player.rotation.y = ride.yaw
        p.set(saddle.x, saddle.y, saddle.z)
        player.updateWorldMatrix(true, true)
        const hips = scene.getObjectByName('mixamorigHips')
        if (hips) {
          hips.getWorldPosition(seat)
          p.x += saddle.x - seat.x
          p.y += saddle.y - seat.y
          p.z += saddle.z - seat.z
        }
        seat.set(saddle.x, saddle.y + 0.1, saddle.z)
        player.visible = follow.current.update(camera, seat, Math.max(reach.current, 1.55), dt, 0.22)
      } else {
        scene.visible = false
        p.x = ride.x
        p.z = ride.z
        const ground = cityActive() ? groundAt(p.x,p.z,p.y) : p.y
        p.y = ground
        follow.current.update(camera, p, Math.max(reach.current, 1.25), dt, 0.46)
      }
      position.x = ride.x
      position.z = ride.z
      position.yaw = ride.yaw
      return
    }
    aboard.current = false
    scene.visible = true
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
      const openX = free(x,p.z,p.x,p.z,p.y)
      const openZ = free(p.x,z,p.x,p.z,p.y)
      if (openX) p.x = x
      if (openZ) p.z = z
      const hit = !openX || !openZ
      if (hit && !blocked.current) impact.amount = 1
      blocked.current = hit
      const turn = angle+character.facing-player.rotation.y
      player.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-16*dt))
    } else blocked.current = false
    if (inputs.delete('Space') && !altitude.current) velocity.current = .51
    velocity.current -= 1.23*dt
    altitude.current = Math.max(0,altitude.current+velocity.current*dt)
    const sidewalk = [p.x,p.z].every(v=>Math.abs(v)>1.1 && Math.abs(v)<10)
    const ground = cityActive() ? groundAt(p.x,p.z,p.y) : sidewalk ? (p.x>1.7 && p.z>1.7 && p.x<9.4 && p.z<9.4 ? .066 : .04) : 0
    p.y = ground+altitude.current
    const back = foothold(p.x, p.z, p.y)
    if (back) {
      p.x = back.x
      p.z = back.z
      altitude.current = 0
      velocity.current = 0
      p.y = cityActive() ? groundAt(p.x, p.z, cityFit.deck) : cityFit.deck
    }
    const clips = {
      idle: take(actions, 'idle', 'breath'),
      walk: take(actions, 'walk', 'walking'),
      run: take(actions, 'run', 'running') ?? take(actions, 'walk', 'walking'),
    }
    const action = clips[p.x===oldX && p.z===oldZ ? 'idle' : run ? 'run' : 'walk']
    if (action && action!==current.current) {
      current.current?.fadeOut(.18)
      action.reset().fadeIn(.18).play()
      current.current = action
    }
    const pace = action === clips.idle ? 1 : run ? 1.05 : .85 + .2 * effort
    current.current?.setEffectiveTimeScale(pace)
    const stepped = p.x !== oldX || p.z !== oldZ
    characterSteps(stepped, !!run, altitude.current <= 0.01, effort, groundSurface(p.x, p.z, p.y))
    player.visible = follow.current.update(camera,p,reach.current,dt)
    position.x = p.x
    position.z = p.z
    position.yaw = camera.rotation.y
  })
  return <group ref={body} position={[0, cityFit.deck, spawnZ]} rotation={[0,character.facing,0]}>
    <primitive object={scene}/>
  </group>
}
