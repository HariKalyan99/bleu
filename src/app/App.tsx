import { Component, lazy, Suspense, type ReactNode } from 'react'

const Preview = lazy(() => import('../game/Preview'))
const supported = Boolean(document.createElement('canvas').getContext('webgl2'))

class SceneBoundary extends Component<{ children: ReactNode }> {
  state = { failed: !supported }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <section className="max-w-md p-8">
      <h1 className="text-2xl font-bold">3D preview unavailable</h1>
      <p className="my-4">Check your connection and enable hardware acceleration in a WebGL 2 browser.</p>
      <button className="bg-electric px-5 py-3 text-midnight" onClick={() => location.reload()}>Retry</button>
    </section>
  }
}

export default function App() {
  return <main className="grid h-dvh place-items-center overflow-hidden">
    <SceneBoundary>
      <Suspense fallback={<label>Loading district…<progress className="mt-3 block accent-electric" /></label>}>
        <Preview />
      </Suspense>
    </SceneBoundary>
  </main>
}
