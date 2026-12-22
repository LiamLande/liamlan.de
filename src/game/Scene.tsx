import { ACESFilmicToneMapping } from 'three'
import { Canvas } from '@react-three/fiber'
import { useStore } from '../store'
import { World } from './World'

export default function Scene() {
  const mode = useStore((s) => s.mode)
  const set = useStore((s) => s.set)
  // The desktop covers the scene, so stop drawing it to save battery.
  return (
    <Canvas
      className="scene"
      shadows="percentage"
      gl={{ alpha: false, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.92 }}
      dpr={[1, 1.75]}
      camera={{ fov: 50, near: 0.05, far: 2600 }}
      frameloop={mode === 'computer' ? 'never' : 'always'}
      onCreated={() => set({ sceneReady: true })}
      aria-label="The boathouse on Jonsvannet in 3D"
    >
      <World />
    </Canvas>
  )
}
