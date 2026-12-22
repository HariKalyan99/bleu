import { Mesh, Raycaster, Vector3, type BufferGeometry, type Intersection, type Object3D } from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'

export const cityView = { wide: false }
export const cityFit = { span: 24, deck: 1.12 }
const safe = { x: 0, z: 1 }

function shore() {
  return cityFit.deck - 0.08
}
export const impact = { amount: 0 }
let target: Object3D | null = null
let job = 0
const ray = new Raycaster()
const origin = new Vector3()
const down = new Vector3(0, -1, 0)
const dir = new Vector3()
const side = new Vector3()
const normal = new Vector3()
ray.firstHitOnly = true

export function cityActive() {
  return target !== null
}

export function attachCity(root: Object3D) {
  const id = ++job
  const meshes: Mesh[] = []
  root.traverse(obj => { if ((obj as Mesh).isMesh) meshes.push(obj as Mesh) })
  let index = 0
  const build = () => {
    if (id !== job) return
    const end = Math.min(index + 80, meshes.length)
    for (; index < end; index++) {
      const mesh = meshes[index]
      const geo = mesh.geometry as BufferGeometry & { boundsTree?: MeshBVH }
      if (geo.getAttribute('position') && !geo.boundsTree) geo.boundsTree = new MeshBVH(geo)
      mesh.raycast = acceleratedRaycast
    }
    if (index < meshes.length) window.setTimeout(build, 0)
    else if (id === job) target = root
  }
  build()
}

export function detachCity() {
  job += 1
  target = null
}

function onLand(hit: Intersection) {
  if (hit.object.name.includes('Water')) return false
  const material = (hit.object as Mesh).material
  const named = Array.isArray(material) ? material[0] : material
  if (named?.name === 'Water' || named?.name?.toLowerCase().includes('water')) return false
  if (!hit.face) return false
  normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
  return normal.y >= 0.55
}

function landHits(x: number, z: number, y: number) {
  ray.firstHitOnly = false
  ray.set(origin.set(x, y + 8, z), down)
  ray.far = y + 10
  const hits = ray.intersectObject(target!, true).filter(onLand)
  ray.firstHitOnly = true
  return hits
}

export type FootSurface = 'grass' | 'wood' | 'stone'

function surfaceOf(hit: Intersection): FootSurface {
  const material = (hit.object as Mesh).material
  const named = Array.isArray(material) ? material[0] : material
  const label = `${hit.object.name} ${named?.name ?? ''}`.toLowerCase()
  if (/plank|wood|ship|timber|hatch|barrel/.test(label)) return 'wood'
  if (/cobble|stone|brick|rock|cliff|gravel/.test(label)) return 'stone'
  return 'grass'
}

export function groundSurface(x: number, z: number, y: number): FootSurface {
  if (!target) return 'grass'
  const hits = landHits(x, z, y)
  let chosen: Intersection | null = null
  let bestGap = 0.35
  for (const hit of hits) {
    const gap = Math.abs(hit.point.y - y)
    if (gap <= bestGap) {
      chosen = hit
      bestGap = gap
    }
  }
  return chosen ? surfaceOf(chosen) : 'grass'
}

export function groundAt(x: number, z: number, y: number) {
  if (!target) return y
  const hits = landHits(x, z, y)
  let best = y
  let bestGap = 0.3
  let near = false
  let deck = -Infinity
  const roof = cityFit.deck + 0.4
  const keep = y >= shore()
  for (const hit of hits) {
    const height = hit.point.y
    if (keep && height < shore()) continue
    const gap = Math.abs(height - y)
    if (height <= y + 0.3 && height >= y - 0.25 && gap <= bestGap) {
      best = height
      bestGap = gap
      near = true
    }
    if (height <= roof && height >= shore() && height > deck) deck = height
  }
  if (near) return best
  if (deck > -Infinity) return deck
  if (keep) return y
  return hits.length ? hits[hits.length - 1].point.y : y
}

function wall(travel: number) {
  const hit = ray.intersectObject(target!, true)[0]
  if (!hit || hit.distance > travel) return false
  if (!hit.face) return true
  normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
  return normal.y < 0.5
}

export function canWalk(x0: number, z0: number, x: number, z: number, y: number, air = 0) {
  if (!target) return true
  dir.set(x - x0, 0, z - z0)
  const distance = dir.length()
  if (distance < 1e-5) return true
  dir.multiplyScalar(1 / distance)
  side.set(-dir.z, 0, dir.x)
  const reach = distance + 0.05
  for (const lift of [0.06, 0.14]) {
    for (const offset of [0, 0.04, -0.04]) {
      origin.set(x0, y + air + lift, z0).addScaledVector(side, offset)
      ray.set(origin, dir)
      ray.far = reach
      if (wall(reach)) return false
    }
  }
  const under = landHits(x, z, y).map(hit => hit.point.y).filter(height => height <= y + 0.35 && height >= shore())
  if (!under.length) return false
  const landing = Math.max(...under)
  return landing >= y - 0.3
}

export function foothold(x: number, z: number, y: number) {
  if (!target) return null
  const supported = landHits(x, z, Math.max(y, cityFit.deck)).some(hit => hit.point.y >= shore() && hit.point.y <= y + 0.45)
  if (supported && y >= shore() - 0.06) {
    safe.x = x
    safe.z = z
    return null
  }
  if (y < shore() - 0.06) return { x: safe.x, z: safe.z }
  return null
}

export function cameraSpan(from: Vector3, direction: Vector3, max: number) {
  if (!target) return max
  ray.set(from, direction)
  ray.far = max
  const hit = ray.intersectObject(target, true)[0]
  return hit ? Math.max(.03, hit.distance - .04) : max
}
