export const beacons = [
  { id: 'west-walk', x: -1.55, z: 4.2 },
  { id: 'east-walk', x: 1.55, z: -5.4 },
  { id: 'north-walk', x: -6.2, z: -1.55 },
  { id: 'south-walk', x: 7.4, z: 1.55 },
  { id: 'park-lawn', x: 8.4, z: 8.2 },
]

export type Progress = { visited: string[]; found: string[]; done: boolean }
const key = 'cityshift-downtown'
const empty: Progress = { visited: [], found: [], done: false }
let state = read()
const listeners = new Set<() => void>()

function read(): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '')
    if (!Array.isArray(saved.visited) || !Array.isArray(saved.found)) return empty
    return { visited: saved.visited.filter((item: unknown) => typeof item === 'string'), found: saved.found.filter((item: unknown) => typeof item === 'string'), done: saved.done === true }
  } catch {
    return empty
  }
}

function update(next: Progress) {
  state = next
  try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* private browsing */ }
  listeners.forEach(listener => listener())
}

export function getProgress() { return state }
export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function markVisited(name: string) {
  if (state.visited.includes(name)) return false
  update({ ...state, visited: [...state.visited, name] })
  return true
}
export function markFound(id: string) {
  if (state.found.includes(id)) return false
  update({ ...state, found: [...state.found, id] })
  return true
}
export function markDone() {
  if (state.done) return false
  update({ ...state, done: true })
  return true
}
export function objective(progress: Progress) {
  if (progress.done) return 'Circuit complete'
  if (progress.visited.length < 3) return `Scout landmarks · ${progress.visited.length}/3`
  if (progress.found.length < beacons.length) return `Recover beacons · ${progress.found.length}/${beacons.length}`
  return 'Report to Central Crossing'
}
