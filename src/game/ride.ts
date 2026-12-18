import { position } from './locations'
import { canWalk, cityActive, groundAt } from './world/cityCollision'

export const parked = { x: -4.95, z: -4.48, yaw: -Math.PI / 2 }
export const ride = { x: parked.x, z: parked.z, yaw: parked.yaw, speed: 0, dismount: null as { x: number; z: number } | null }

type View = { driving: boolean; near: boolean }
let view: View = { driving: false, near: false }
const listeners = new Set<() => void>()

export function getRide() {
  return view
}

export function subscribeRide(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function publish(next: View) {
  if (next.driving === view.driving && next.near === view.near) return
  view = next
  listeners.forEach(listener => listener())
}

export function markNear(near: boolean) {
  publish({ driving: view.driving, near })
}

export function toggleRide() {
  if (!view.driving && !view.near) return
  if (view.driving) {
    const y = cityActive() ? groundAt(ride.x, ride.z, 1.2) : 1.12
    const spot = [1, -1].map(side => {
      const yaw = ride.yaw + side * Math.PI / 2
      return { x: ride.x - Math.sin(yaw) * 0.45, z: ride.z - Math.cos(yaw) * 0.45 }
    }).find(spot => !cityActive() || canWalk(ride.x, ride.z, spot.x, spot.z, y)) ?? {
      x: ride.x - Math.sin(ride.yaw + Math.PI / 2) * 0.45,
      z: ride.z - Math.cos(ride.yaw + Math.PI / 2) * 0.45,
    }
    ride.speed = 0
    ride.dismount = spot
    position.x = spot.x
    position.z = spot.z
    publish({ driving: false, near: true })
    return
  }
  ride.speed = 0
  publish({ driving: true, near: true })
}
