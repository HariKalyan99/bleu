import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Box3, type AnimationAction, type Group } from 'three'
import { FollowCamera, spawnZ, reach as defaultReach, pitch as defaultPitch } from './camera'
import { obstacles, metresPerUnit } from './world/district'
import { trafficBoxes } from './world/trafficBoxes'
import { canWalk, cityActive, cityFit, foothold, groundAt, impact } from './world/cityCollision'

import { character, inputs, stick } from './controls'
import { position } from './locations'
import { getRide, ride } from './ride'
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
  const yaw = useRef(0)
  const pitch = useRef(defaultPitch)
  const locked = useRef(false)
  const {camera,gl} = useThree()
  useEffect(() => {
    const player = body.current!
    player.scale.setScalar(1)
    player.updateWorldMatrix(true, true)
    const bounds = new Box3().setFromObject(scene)
    player.scale.setScalar(character.height / metresPerUnit / (bounds.max.y - bounds.min.y))
    scene.traverse(obj => { obj.castShadow = true; obj.frustumCulled = false })
    let distance = defaultReach
    const touches = new Map<number,PointerEvent>()
    const span = () => {
      const [a,b] = touches.values()
      return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
    }
    let pointer = -1, x = 0, y = 0
    let lookX = 0, lookY = 0, lookReady = false, captured = false
    const canvas = gl.domElement
    canvas.classList.add('touch-none')
    canvas.tabIndex = 0
    canvas.style.outline = 'none'
    const applyLook = () => camera.rotation.set(-pitch.current, yaw.current, 0, 'YXZ')
    const turn = (dx:number, dy:number, mouse:boolean) => {
      yaw.current -= dx * (mouse ? 0.0028 : 0.0085)
      pitch.current = Math.min(1.1, Math.max(.05, pitch.current + dy * (mouse ? 0.0022 : 0.0065)))
      applyLook()
    }
    const down = (e:PointerEvent) => {
      if (locked.current) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (touches.size >= 2) return
      touches.set(e.pointerId,e)
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      x = e.clientX
      y = e.clientY
    }
    const lookMove = (e:PointerEvent) => {
      if (getRide().driving || !locked.current) return
      if (e.pointerType && e.pointerType !== 'mouse') return
      let dx = e.movementX, dy = e.movementY
      if (!dx && !dy && document.pointerLockElement !== canvas && lookReady) {
        dx = e.clientX - lookX
        dy = e.clientY - lookY
      }
      lookX = e.clientX
      lookY = e.clientY
      lookReady = true
      if (dx || dy) turn(dx, dy, true)
    }
    const setLookMode = (on:boolean) => {
      locked.current = on
      canvas.style.cursor = on ? 'none' : ''
      touches.clear()
      pointer = -1
      lookReady = false
      if (!on) captured = false
      if (on) canvas.focus()
    }
    const captureMouse = () => {
      if (getRide().driving) return
      setLookMode(true)
      if (document.pointerLockElement !== canvas) void canvas.requestPointerLock()?.catch(() => {})
    }
    const holdMouse = () => {
      if (getRide().driving || !locked.current) return
      if (document.pointerLockElement !== canvas) void canvas.requestPointerLock()?.catch(() => {})
    }
    let clickTimer = 0
    const onClick = (e:MouseEvent) => {
      if (e.button !== 0 || getRide().driving || locked.current) return
      window.clearTimeout(clickTimer)
      clickTimer = window.setTimeout(() => {
        if (!locked.current && !getRide().driving) captureMouse()
      }, 220)
    }
    const move = (e:PointerEvent) => {
      if (locked.current) return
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
      if (!getRide().driving) turn(e.clientX-x, e.clientY-y, false)
      x = e.clientX
      y = e.clientY
    }
    applyLook()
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
    const toggleLock = (e:MouseEvent) => {
      if (e.button !== 0 || getRide().driving) return
      e.preventDefault()
      window.clearTimeout(clickTimer)
      if (locked.current) {
        setLookMode(false)
        if (document.pointerLockElement === canvas) void document.exitPointerLock()
        return
      }
      captureMouse()
    }
    const syncLock = () => {
      captured = document.pointerLockElement === canvas
      if (captured) setLookMode(true)
    }
    const key = (e:KeyboardEvent) => {
      if (e.key === 'Escape' && locked.current) {
        setLookMode(false)
        if (document.pointerLockElement === canvas) void document.exitPointerLock()
      }
      if (!keys.test(e.code) || (e.target instanceof HTMLInputElement)) return
      e.preventDefault()
      if (e.type==='keyup') inputs.delete(e.code)
      else if (!e.repeat) inputs.add(e.code)
    }
    const clear = () => {
      inputs.clear()
      if (document.pointerLockElement === canvas) void document.exitPointerLock()
    }
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',key)
    window.addEventListener('blur',clear)
    canvas.addEventListener('pointerdown',down)
    canvas.addEventListener('pointerdown',holdMouse)
    canvas.addEventListener('pointermove',move)
    canvas.addEventListener('lostpointercapture',up)
    canvas.addEventListener('wheel',zoom)
    canvas.addEventListener('click', onClick)
    canvas.addEventListener('dblclick', toggleLock)
    document.addEventListener('pointerlockchange', syncLock)
    document.addEventListener('pointermove', lookMove)
    setLookMode(true)
    return () => {
      clear()
      if (document.pointerLockElement === canvas) void document.exitPointerLock()
      canvas.style.cursor = ''
      canvas.removeAttribute('tabindex')
      canvas.classList.remove('touch-none')
      current.current = null
      window.removeEventListener('keydown',key)
      window.removeEventListener('keyup',key)
      window.removeEventListener('blur',clear)
      window.clearTimeout(clickTimer)
      canvas.removeEventListener('pointerdown',down)
      canvas.removeEventListener('pointerdown',holdMouse)
      canvas.removeEventListener('pointermove',move)
      canvas.removeEventListener('lostpointercapture',up)
      canvas.removeEventListener('wheel',zoom)
      canvas.removeEventListener('click', onClick)
      canvas.removeEventListener('dblclick', toggleLock)
      document.removeEventListener('pointerlockchange', syncLock)
      document.removeEventListener('pointermove', lookMove)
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
      if (!aboard.current) {
        yaw.current = ride.yaw
        pitch.current = defaultPitch
        if (locked.current) {
          locked.current = false
          gl.domElement.style.cursor = ''
          if (document.pointerLockElement === gl.domElement) void document.exitPointerLock()
        }
      }
      aboard.current = true
      scene.visible = false
      p.x = ride.x
      p.z = ride.z
      const ground = cityActive() ? groundAt(p.x,p.z,p.y) : p.y
      p.y = ground
      const chase = ride.yaw - yaw.current
      yaw.current += Math.atan2(Math.sin(chase), Math.cos(chase)) * (1 - Math.exp(-2.4 * dt))
      pitch.current += (defaultPitch - pitch.current) * (1 - Math.exp(-2.4 * dt))
      camera.rotation.set(-pitch.current, yaw.current, 0, 'YXZ')
      follow.current.update(camera, p, Math.max(reach.current, 1.25), dt, 0.46)
      position.x = p.x
      position.z = p.z
      position.yaw = ride.yaw
      return
    }
    if (aboard.current) {
      locked.current = true
      gl.domElement.style.cursor = 'none'
      gl.domElement.focus()
    }
    aboard.current = false
    scene.visible = true
    camera.rotation.set(-pitch.current, yaw.current, 0, 'YXZ')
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
    player.visible = follow.current.update(camera,p,reach.current,dt)
    position.x = p.x
    position.z = p.z
    position.yaw = yaw.current
  })
  return <group ref={body} position={[0, cityFit.deck, spawnZ]} rotation={[0,character.facing,0]}>
    <primitive object={scene}/>
  </group>
}
