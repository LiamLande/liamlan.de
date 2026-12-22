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
      dpr={[1, 1.75]}
      camera={{ fov: 50, near: 0.05, far: 1800 }}
      frameloop={mode === 'computer' ? 'never' : 'always'}
      onCreated={() => set({ sceneReady: true })}
      aria-label="3D boathouse by a fjord"
    >
      <World />
    </Canvas>
  )
}
