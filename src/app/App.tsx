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
      <Suspense fallback={<section className="grid justify-items-center gap-4 px-6 text-center">
        <p className="font-mono text-xs tracking-[0.35em] text-electric">BLEU</p>
        <h1 className="text-5xl font-black tracking-[-.08em] italic">BLEU</h1>
        <p className="text-sm text-cloud/80">The waterfront is coming into view.</p>
        <progress className="h-1 w-48 accent-electric" />
      </section>}>
        <Preview />
      </Suspense>
    </SceneBoundary>
  </main>
}
