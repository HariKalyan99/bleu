import { useAnimations, useGLTF } from '@react-three/drei'
import { useEffect, useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { AmbientLight, Box3, Color, DirectionalLight, DoubleSide, FrontSide, LoopRepeat, Material, Mesh, MeshStandardMaterial, OrthographicCamera, Raycaster, Vector3, WebGLRenderTarget } from 'three'
import { metresPerUnit } from './district'
import { attachCity, cityFit, cityView, detachCity } from './cityCollision'
import { setCityChart } from './cityChart'

export const cityUrl = '/world/fort_royale.glb'

export function CityMap({ onReady, reduced }: { onReady: () => void; reduced: boolean }) {
  const { scene, animations } = useGLTF(cityUrl)
  const gl = useThree(state => state.gl)
  const { actions } = useAnimations(animations, scene)
  useEffect(() => {
    const clip = actions.Main
    if (!clip || reduced) return
    clip.reset().setLoop(LoopRepeat, Infinity).fadeIn(0.4).play()
    return () => { clip.fadeOut(0.2) }
  }, [actions, reduced])
  useLayoutEffect(() => {
    scene.position.set(0, 0, 0)
    scene.scale.set(1, 1, 1)
    scene.updateMatrixWorld(true)
    const box = new Box3().setFromObject(scene)
    const center = box.getCenter(new Vector3())
    const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z)
    let scale = 1
    const place = () => {
      scene.scale.setScalar(scale)
      scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale)
      scene.updateMatrixWorld(true)
    }
    place()
    let doorHeight = 0
    let carHeight = 0
    scene.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const height = new Box3().setFromObject(obj).getSize(new Vector3()).y
      if (obj.name.includes('OldDoubleDoor')) doorHeight = Math.max(doorHeight, height)
      if (obj.name === 'Car_Yellow_Wheels_0') carHeight = height
    })
    if (doorHeight > 0) scale *= (2.35 / metresPerUnit) / doorHeight
    else if (carHeight > 0) scale = (96 / span) * ((1.55 / metresPerUnit) / carHeight)
    else scale = 96 / span
    place()
    const fitted = new Box3().setFromObject(scene)
    cityFit.span = Math.max(fitted.max.x - fitted.min.x, fitted.max.z - fitted.min.z)
    scene.traverse(obj => {
      obj.frustumCulled = true
      obj.castShadow = false
      obj.receiveShadow = true
      if (!(obj instanceof Mesh)) return
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const material of materials) {
        if (material instanceof Material) {
          material.side = DoubleSide
          material.shadowSide = FrontSide
        }
        if (material instanceof MeshStandardMaterial && material.name === 'Highway') material.color.set('#8a94a2')
      }
    })
    const probe = new Raycaster(new Vector3(0, 12, 1), new Vector3(0, -1, 0), 0, 24)
    const street = probe.intersectObject(scene, true).find(hit => {
      const material = (hit.object as Mesh).material
      const named = Array.isArray(material) ? material[0] : material
      if (hit.object.name.includes('Water') || named?.name?.toLowerCase().includes('water') || !hit.face) return false
      return hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y >= 0.55
    })
    if (street) cityFit.deck = street.point.y
    cityView.wide = true
    try {
      const half = cityFit.span / 2
      const mapCamera = new OrthographicCamera(-half, half, half, -half, 0.1, Math.max(80, cityFit.span * 2))
      mapCamera.position.set(0, Math.max(40, cityFit.span), 0)
      mapCamera.up.set(0, 0, -1)
      mapCamera.lookAt(0, 0, 0)
      const shot = new WebGLRenderTarget(512, 512)
      const previous = gl.getRenderTarget()
      const clear = new Color()
      gl.getClearColor(clear)
      const alpha = gl.getClearAlpha()
      const fill = new AmbientLight('#ffffff', 1.5)
      const key = new DirectionalLight('#ffdab9', 2.2)
      key.position.set(-6, 10, 4)
      scene.add(fill, key)
      const pixels = new Uint8Array(512 * 512 * 4)
      try {
        gl.setRenderTarget(shot)
        gl.setClearColor('#243044', 1)
        gl.clear()
        gl.render(scene, mapCamera)
        gl.readRenderTargetPixels(shot, 0, 0, 512, 512, pixels)
      } finally {
        scene.remove(fill, key)
        gl.setRenderTarget(previous)
        gl.setClearColor(clear, alpha)
        shot.dispose()
      }
      const board = document.createElement('canvas')
      board.width = board.height = 512
      const context = board.getContext('2d')
      if (context) {
        const image = context.createImageData(512, 512)
        for (let y = 0; y < 512; y++) image.data.set(pixels.subarray((511 - y) * 2048, (512 - y) * 2048), y * 2048)
        context.putImageData(image, 0, 0)
        setCityChart(board.toDataURL('image/jpeg', 0.72))
      }
    } catch { /* the overhead map is optional */ }
    onReady()
    attachCity(scene)
    return () => {
      detachCity()
      cityView.wide = false
      scene.position.set(0, 0, 0)
      scene.scale.set(1, 1, 1)
    }
  }, [gl, onReady, scene])
  return <primitive object={scene} />
}
