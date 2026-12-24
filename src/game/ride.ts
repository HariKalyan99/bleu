import { position } from './locations'
import { canWalk, cityActive, groundAt, inSea, shoreSpot } from './world/cityCollision'

export type MountId = 'car' | 'horse' | 'boat'

export const parked = { x: -1.2, z: -0.2, yaw: 0 }
export const mounts = {
  car: { x: parked.x, z: parked.z, yaw: parked.yaw, speed: 0 },
  horse: { x: 4.55, z: 10.18, yaw: 0.35, speed: 0 },
  boat: { x: -9.42, z: 7.5, yaw: 0, speed: 0 },
}
export const ride = { x: parked.x, z: parked.z, yaw: parked.yaw, speed: 0, dismount: null as { x: number; z: number } | null }

type View = { driving: boolean; near: boolean; mount: MountId | null }
let view: View = { driving: false, near: false, mount: null }
const listeners = new Set<() => void>()

export function getRide() {
  return view
}

export function subscribeRide(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function publish(next: View) {
  if (next.driving === view.driving && next.near === view.near && next.mount === view.mount) return
  view = next
  listeners.forEach(listener => listener())
}

export function poseOf(id: MountId) {
  return view.driving && view.mount === id ? ride : mounts[id]
}

function nearest() {
  const ids = ['car', 'horse', 'boat'] as const
  return ids.reduce((best, id) => {
    const gap = Math.hypot(mounts[id].x - position.x, mounts[id].z - position.z)
    const bestGap = Math.hypot(mounts[best].x - position.x, mounts[best].z - position.z)
    return gap < bestGap ? id : best
  })
}

function shoreFromBoat() {
  for (const radius of [0.55, 0.8, 1.05, 1.3, 1.55, 1.8]) {
    for (let i = 0; i < 16; i++) {
      const yaw = ride.yaw + i * Math.PI / 8
      const x = ride.x - Math.sin(yaw) * radius
      const z = ride.z - Math.cos(yaw) * radius
      if (shoreSpot(x, z) != null) return { x, z }
    }
  }
  return { x: ride.x, z: ride.z }
}

export function refreshNear() {
  if (view.driving) {
    publish({ driving: true, near: true, mount: view.mount })
    return
  }
  const mount = nearest()
  const spot = mounts[mount]
  const reach = mount === 'horse' ? 0.95 : mount === 'boat' ? 1.85 : 0.7
  const near = Math.hypot(spot.x - position.x, spot.z - position.z) < reach
  publish({ driving: false, near, mount: near ? mount : null })
}

function remember(id: MountId) {
  mounts[id].x = ride.x
  mounts[id].z = ride.z
  mounts[id].yaw = ride.yaw
  mounts[id].speed = 0
}

export function toggleRide() {
  if (!view.driving && !view.near) return
  if (view.driving && view.mount) {
    const y = cityActive() ? groundAt(ride.x, ride.z, 1.2) : 1.12
    const gap = view.mount === 'horse' ? 0.58 : view.mount === 'boat' ? 0.7 : 0.45
    const spot = view.mount === 'boat' ? shoreFromBoat() : [1, -1].map(side => {
      const yaw = ride.yaw + side * Math.PI / 2
      return { x: ride.x - Math.sin(yaw) * gap, z: ride.z - Math.cos(yaw) * gap }
    }).find(spot => !cityActive() || canWalk(ride.x, ride.z, spot.x, spot.z, y)) ?? {
      x: ride.x - Math.sin(ride.yaw + Math.PI / 2) * gap,
      z: ride.z - Math.cos(ride.yaw + Math.PI / 2) * gap,
    }
    if (view.mount === 'boat' && cityActive() && !inSea(spot.x, spot.z)) return
    ride.speed = 0
    remember(view.mount)
    ride.dismount = spot
    position.x = spot.x
    position.z = spot.z
    publish({ driving: false, near: true, mount: view.mount })
    return
  }
  const id = view.mount ?? nearest()
  ride.x = mounts[id].x
  ride.z = mounts[id].z
  ride.yaw = mounts[id].yaw
  ride.speed = 0
  publish({ driving: true, near: true, mount: id })
}
