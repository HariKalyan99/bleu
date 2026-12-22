import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Box3, MeshStandardMaterial, Vector3, type Group, type Material, type Mesh, type Object3D } from 'three'
import { cityFit } from './cityCollision'

export const backdropUrls = {
  mountains: '/world/backdrop/mountains.glb',
  mountainGroup: '/world/backdrop/mountain-group.glb',
  mountain: '/world/backdrop/mountain.glb',
} as const

const spanRef = 24

type Spec = {
  url: string
  angle: number
  radius: number
  height: number
}

const ranges: Spec[] = [
  { url: backdropUrls.mountains, angle: -0.18, radius: 27, height: 8.6 },
  { url: backdropUrls.mountains, angle: 1.12, radius: 28, height: 7.8 },
  { url: backdropUrls.mountainGroup, angle: 2.18, radius: 26, height: 7.4 },
  { url: backdropUrls.mountainGroup, angle: 3.28, radius: 27, height: 7.1 },
  { url: backdropUrls.mountains, angle: 4.35, radius: 28, height: 8.1 },
  { url: backdropUrls.mountain, angle: 5.42, radius: 25, height: 6.6 },
  { url: backdropUrls.mountain, angle: 0.55, radius: 30, height: 6.9 },
  { url: backdropUrls.mountainGroup, angle: 1.62, radius: 31, height: 6.4 },
  { url: backdropUrls.mountains, angle: 2.72, radius: 30, height: 7.6 },
]

const wash: Record<string, string> = {
  Stone: '#7d8478',
  Snow: '#e4e8ea',
  Dirt: '#8a6a4a',
}

function dress(material: Material) {
  if (!(material instanceof MeshStandardMaterial)) return material
  const copy = material.clone()
  copy.metalness = 0
  copy.roughness = 0.92
  copy.fog = true
  const color = wash[copy.name]
  if (color) copy.color.set(color)
  return copy
}

function prepare(root: Object3D) {
  root.traverse(obj => {
    obj.raycast = () => null
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.frustumCulled = true
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(dress) : dress(mesh.material)
  })
  return root
}

function fitHeight(root: Object3D, height: number) {
  root.position.set(0, 0, 0)
  root.scale.setScalar(1)
  root.updateMatrixWorld(true)
  const size = new Box3().setFromObject(root).getSize(new Vector3())
  root.scale.setScalar(height / Math.max(size.y, 1e-4))
  root.updateMatrixWorld(true)
  root.position.y -= new Box3().setFromObject(root).min.y
  return root
}

function Piece({ url, angle, radius, height }: Spec) {
  const { scene } = useGLTF(url)
  const model = useMemo(() => fitHeight(prepare(scene.clone(true)), height), [scene, height])
  return <group position={[Math.sin(angle) * radius, 0, Math.cos(angle) * radius]} rotation={[0, angle, 0]}>
    <primitive object={model} />
  </group>
}

export function Backdrop() {
  const root = useRef<Group>(null)
  useFrame(() => {
    const node = root.current
    if (!node) return
    node.scale.setScalar(Math.max(cityFit.span, 16) / spanRef)
  })
  return <group ref={root} name="backdrop">
    {ranges.map((item, index) => <Piece key={`range-${index}`} {...item} />)}
  </group>
}
