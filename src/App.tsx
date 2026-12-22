import { Component, Suspense, lazy, useState, type ReactNode } from 'react'
import { useStore } from './store'
import { Intro } from './ui/Intro'
import { Desktop } from './os/Desktop'

// Three.js is the heavy part, so it loads after the title screen has painted.
const Scene = lazy(async () => {
  await document.fonts.load('700 100px "Familjen Grotesk Variable"').catch(() => {})
  const [scene, { ready }] = await Promise.all([import('./game/Scene'), import('./game/assets')])
  await ready
  return scene
})

const Hud = lazy(() => import('./ui/Hud').then((m) => ({ default: m.Hud })))

function hasWebGL() {
  try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false }
}

class Guard extends Component<{ children: ReactNode; onFail: () => void }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.bad ? null : this.props.children }
}

export function App() {
  const mode = useStore((s) => s.mode)
  const [can3d, setCan3d] = useState(hasWebGL)
  return (
    <main>
      {can3d && <Guard onFail={() => setCan3d(false)}><Suspense fallback={null}><Scene /></Suspense></Guard>}
      {mode === 'intro' && <Intro can3d={can3d} />}
      {(mode === 'walk' || mode === 'row') && <Suspense fallback={null}><Hud /></Suspense>}
      {mode === 'computer' && <Desktop can3d={can3d} />}
    </main>
  )
}
