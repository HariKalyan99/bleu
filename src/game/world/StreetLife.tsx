import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DataTexture, RepeatWrapping, LinearMipMapLinearFilter, type Group } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { character } from '../controls'

function asphalt() {
  const pixels = new Uint8Array(256*256*4)
  for (let i=0;i<pixels.length;i+=4) {
    const grain = 11+Math.floor(Math.random()*13)
    pixels.set([grain,grain+3,grain+7,255],i)
  }
  const texture = new DataTexture(pixels,256,256)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(48,48)
  texture.generateMipmaps = true
  texture.minFilter = LinearMipMapLinearFilter
  texture.needsUpdate = true
  return texture
}

export function Road() {
  const map = useMemo(()=>asphalt(),[])
  useEffect(()=>()=>map.dispose(),[map])
  return <mesh rotation-x={-Math.PI/2} receiveShadow>
    <planeGeometry args={[24,24]}/>
    <meshStandardMaterial map={map} roughness={.95}/>
  </mesh>
}

function Walker({index}:{index:number}) {
  const {scene,animations} = useGLTF(character.url)
  const model = useMemo(()=>clone(scene),[scene])
  const {actions} = useAnimations(animations,model)
  const body = useRef<Group>(null)
  const speed = .15+index*.009
  useEffect(()=>{
    const action = actions.Walk ?? actions.walk
    action?.reset().setEffectiveTimeScale(speed/.2).play()
    return ()=>{ action?.stop() }
  },[actions,speed])
  useFrame(({clock})=>{
    const t = (clock.elapsedTime*speed+index*3.37)%14
    const side = index%2 ? -1 : 1
    const along = (index%4<2 ? 1 : -1)*(2.3+Math.min(t,14-t))
    const person = body.current!
    if (index<4) person.position.set(side*1.43,.04,along)
    else person.position.set(along,.04,side*1.43)
    const angle = (index<4?0:Math.PI/2)+(index%4<2?0:Math.PI)+(t<7?0:Math.PI)
    person.rotation.y = angle
  })
  return <group ref={body} scale={.118+index*.002}><primitive object={model}/></group>
}

export function Pedestrians({compact}:{compact:boolean}) {
  return Array.from({length:compact?2:6},(_,index)=><Walker key={index} index={index}/>)
}
