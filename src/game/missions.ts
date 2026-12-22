export const beacons = [
  { id: 'courtyard', x: -5.4, z: -2.8 },
  { id: 'harbor', x: -9.2, z: -0.8 },
  { id: 'galleon', x: 5.8, z: -3.6 },
  { id: 'gate', x: 3.2, z: 8.8 },
  { id: 'road', x: -1.4, z: 0.6 },
]

export type Progress = { visited: string[]; found: string[]; done: boolean }
const key = 'cityshift-fort'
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
  if (progress.visited.length < 4) return `Scout Bleu · ${progress.visited.length}/4`
  if (progress.found.length < beacons.length) return `Recover beacons · ${progress.found.length}/${beacons.length}`
  return 'Report to the Courtyard'
}
