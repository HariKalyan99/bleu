export type ShipPhase = 'open' | 'aboard' | 'left'

type Way = { ax: number; az: number; ay: number; bx: number; bz: number; by: number; half: number }

export const boardWay: Way = { ax: 5.05, az: -0.78, ay: 1.32, bx: 6.02, bz: -1.18, by: 1.565, half: 0.3 }
export const exitWay: Way = { ax: 5.78, az: -2.16, ay: 1.563, bx: 3.78, bz: -1.88, by: 1.315, half: 0.32 }

const listeners = new Set<() => void>()
let phase: ShipPhase = 'open'

export function getShipPhase() {
  return phase
}

export function subscribeShip(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function resetShip() {
  setPhase('open')
}

function setPhase(next: ShipPhase) {
  if (phase === next) return
  phase = next
  listeners.forEach(listener => listener())
}

function along(way: Way, x: number, z: number) {
  const dx = way.bx - way.ax
  const dz = way.bz - way.az
  const span = dx * dx + dz * dz
  const t = ((x - way.ax) * dx + (z - way.az) * dz) / span
  const clamped = Math.min(1, Math.max(0, t))
  const px = way.ax + dx * clamped
  const pz = way.az + dz * clamped
  return { t, dist: Math.hypot(x - px, z - pz), y: way.ay + (way.by - way.ay) * clamped }
}

function onWay(way: Way, x: number, z: number, pad = 0.08) {
  const hit = along(way, x, z)
  return hit.t >= -pad && hit.t <= 1 + pad && hit.dist <= way.half
}

export function shipHeight(x: number, z: number, y: number) {
  if (phase === 'left') return null
  for (const way of [boardWay, exitWay]) {
    if (!onWay(way, x, z)) continue
    if (way === exitWay && phase !== 'aboard' && y < 1.45) continue
    const height = along(way, x, z).y
    if (Math.abs(height - y) <= 0.34) return height
  }
  return null
}

export function shipSupported(x: number, z: number, y: number) {
  return shipHeight(x, z, y) !== null
}

function onDeck(x: number, z: number, y: number) {
  return y > 1.48 && x > 3.2 && x < 11.4 && z > -8.1 && z < 1.6
}

export function shipStep(x0: number, z0: number, x: number, z: number, y: number) {
  const fromBoard = onWay(boardWay, x0, z0)
  const toBoard = onWay(boardWay, x, z)
  const fromExit = onWay(exitWay, x0, z0)
  const toExit = onWay(exitWay, x, z)
  if (!fromBoard && !toBoard && !fromExit && !toExit) {
    if (phase === 'aboard' && onDeck(x0, z0, y) && !onDeck(x, z, y) && !toExit) return false
    return null
  }
  if (phase === 'left') {
    const climbing = (toBoard && along(boardWay, x, z).t > 0.24)
      || (toExit && along(exitWay, x, z).t < 0.9)
    return climbing ? false : null
  }
  if (fromBoard || toBoard) {
    if (phase === 'aboard' && along(boardWay, x, z).t < along(boardWay, x0, z0).t - 0.01) return false
    if (toBoard || fromBoard) return true
  }
  if (fromExit || toExit) {
    const goingAshore = along(exitWay, x, z).t >= along(exitWay, x0, z0).t - 0.02
    if (phase !== 'aboard' && !fromExit) return false
    if (!goingAshore && phase === 'aboard' && along(exitWay, x0, z0).t > 0.72) return false
    return phase === 'aboard' || fromExit
  }
  return null
}

export function noteShip(x: number, z: number, y: number) {
  if (phase === 'left') return
  if (y > 1.48 && (onDeck(x, z, y) || onWay(boardWay, x, z) || onWay(exitWay, x, z))) setPhase('aboard')
  if (phase === 'aboard' && Math.hypot(x - exitWay.bx, z - exitWay.bz) < 0.08 && y < 1.335) setPhase('left')
}

export function shipHint(current: ShipPhase) {
  if (current === 'aboard') return 'Get off at the other end. Walk to the shore rail and step down onto the path. Once you leave, the ship stays closed.'
  if (current === 'left') return 'You left the ship. The way back is closed.'
  return ''
}
