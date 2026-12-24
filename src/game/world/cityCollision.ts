import { Mesh, Raycaster, Vector3, type BufferGeometry, type Intersection, type Object3D } from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'
import { resetShip, shipHeight, shipStep, shipSupported } from '../shipRoute'

export const cityView = { wide: false }
export const cityFit = { span: 24, deck: 1.12 }
export const sea = { y: 0.79, limitX: 23.2, limitZ: 24.2 }

export function inSea(x: number, z: number) {
  return Math.abs(x) <= sea.limitX && Math.abs(z) <= sea.limitZ
}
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
  resetShip()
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

export function waterHeight(x: number, z: number) {
  if (!target) return null
  ray.firstHitOnly = false
  ray.set(origin.set(x, 6, z), down)
  ray.far = 8
  const hit = ray.intersectObject(target, true).find(item => {
    const material = (item.object as Mesh).material
    const named = Array.isArray(material) ? material[0] : material
    return item.object.name.includes('Water') || named?.name === 'Water' || !!named?.name?.toLowerCase().includes('water')
  })
  ray.firstHitOnly = true
  return hit ? hit.point.y : null
}

export function landHeight(x: number, z: number, y: number) {
  if (!target) return null
  const hits = landHits(x, z, y).map(hit => hit.point.y).filter(height => height >= shore())
  return hits.length ? Math.max(...hits) : null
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
  const ramp = shipHeight(x, z, y)
  if (ramp !== null) return ramp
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
  const water = seaFloor(x, z)
  if (near && (water == null || best >= water - 0.01)) return best
  if (deck > -Infinity && (water == null || deck >= water - 0.01)) return deck
  if (water != null) {
    const shoreLand = hits.map(hit => hit.point.y).filter(height => height >= water - 0.01 && height <= water + 1.35)
    if (shoreLand.length && y <= water + 0.45) return Math.max(...shoreLand)
    return water
  }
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

function seaFloor(x: number, z: number) {
  if (!inSea(x, z)) return null
  return waterHeight(x, z) ?? sea.y
}

function bedHeight(x: number, z: number, y: number) {
  const hits = landHits(x, z, y).map(hit => hit.point.y)
  return hits.length ? Math.max(...hits) : null
}

function openWater(x: number, z: number, y: number) {
  const water = seaFloor(x, z)
  if (water == null) return false
  const bed = bedHeight(x, z, y)
  return bed == null || bed < water + 0.005
}

export function clearWater(x: number, z: number) {
  return openWater(x, z, 1.4)
}

export function shoreSpot(x: number, z: number) {
  const water = seaFloor(x, z) ?? sea.y
  const bed = bedHeight(x, z, 1.4)
  if (bed == null || bed < water + 0.04) return null
  if (bed > Math.max(cityFit.deck + 0.42, sea.y + 0.7)) return null
  return bed
}

export function swimmingAt(x: number, z: number, y: number) {
  return openWater(x, z, y)
}

export function swimHeight(x: number, z: number) {
  const water = seaFloor(x, z)
  return water == null ? null : water - 0.2
}

export function canWalk(x0: number, z0: number, x: number, z: number, y: number, air = 0, feet = false, afloat = false) {
  if (!target) return true
  if (afloat && !inSea(x, z)) return false
  if (feet) {
    const passage = shipStep(x0, z0, x, z, y)
    if (passage !== null) return passage
  }
  const fromWater = afloat && openWater(x0, z0, y)
  const toWater = afloat && openWater(x, z, y)
  const climb = (seaFloor(x0, z0) ?? sea.y) + 1.35
  const floor = seaFloor(x, z) != null || seaFloor(x0, z0) != null ? (seaFloor(x, z) ?? sea.y) - 0.01 : shore()
  const under = landHits(x, z, y).map(hit => hit.point.y).filter(height => height >= floor && height <= (fromWater ? climb : y + 0.35))
  const landing = under.length ? Math.max(...under) : null
  const shoreClimb = fromWater && landing != null && landing <= climb
  if (!toWater && !shoreClimb) {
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
  }
  if (landing == null) return toWater
  if (landing >= y - 0.3) return true
  if (toWater) return true
  return shoreClimb
}

export function foothold(x: number, z: number, y: number) {
  if (!target) return null
  if (shipSupported(x, z, y)) {
    safe.x = x
    safe.z = z
    return null
  }
  const water = seaFloor(x, z)
  const supported = landHits(x, z, Math.max(y, cityFit.deck)).some(hit => hit.point.y >= (water == null ? shore() : water - 0.01) && hit.point.y <= y + 0.45)
  if (supported && y >= shore() - 0.06) {
    safe.x = x
    safe.z = z
    return null
  }
  if (seaFloor(x, z) != null) {
    safe.x = x
    safe.z = z
    return null
  }
  if (y < shore() - 0.06 || !inSea(x, z)) return { x: safe.x, z: safe.z }
  return null
}

export function cameraSpan(from: Vector3, direction: Vector3, max: number) {
  if (!target) return max
  ray.set(from, direction)
  ray.far = max
  const hit = ray.intersectObject(target, true)[0]
  return hit ? Math.max(.03, hit.distance - .04) : max
}
