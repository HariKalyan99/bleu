export const cityChart = { url: '' }
const listeners = new Set<() => void>()

export function setCityChart(url: string) {
  cityChart.url = url
  listeners.forEach(listener => listener())
}

export function subscribeChart(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
